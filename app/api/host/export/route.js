import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { fail } from '@/lib/http';
import { WORKSHOP } from '@/lib/config';
import { loadAll } from '@/lib/load';
import { visible, summary, planRows, actionCards, ownershipRows, fmtDue } from '@/lib/flow';
import { report } from '@/lib/kinds';
import { reportMd } from '@/lib/reportmd';

export const dynamic = 'force-dynamic';

const fmtTime = (iso) =>
  new Date(iso).toLocaleString('nb-NO', { timeZone: 'Europe/Oslo', dateStyle: 'short', timeStyle: 'short' });
const fmtDate = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('nb-NO', { timeZone: 'Europe/Oslo' }) : '');

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows) => '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
const oneLine = (s) => String(s || '').replace(/\s*\n\s*/g, ' ');

function groupOrder(name) {
  const i = WORKSHOP.groups.indexOf(name);
  return i === -1 ? 999 : i;
}

function file(body, type, name) {
  return new Response(body, {
    headers: {
      'Content-Type': `${type}; charset=utf-8`,
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}

// format=csv: alle svar. format=plan: handlingsplanen. format=md: resultat og alle svar som tekst.
export async function GET(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const format = new URL(req.url).searchParams.get('format') || 'csv';

  try {
    const all = await loadAll(db());
    const { categories, questions, responses, votes } = all;
    const stamp = new Date().toISOString().slice(0, 10);
    const voteCount = {};
    for (const x of votes) voteCount[x.response_id] = (voteCount[x.response_id] || 0) + 1;
    const textOf = (id) => responses.find((r) => r.id === id)?.answer || '';

    if (format === 'json') {
      const body = JSON.stringify({ title: WORKSHOP.title, exported: new Date().toISOString(), ...report(all) }, null, 2);
      return file(body, 'application/json', `sluttrapport-${stamp}.json`);
    }
    const p30 = questions.find((x) => x.kind === 'plan30');
    if (format === 'plan' && p30) {
      const rep = report(all);
      const rows = [['Eksperiment', 'Tittel', 'Eier', 'Første leveranse', 'Frist']];
      for (const e of rep.experiments) rows.push([e.label, e.title, e.owner || '', e.deliverable || '', fmtDue(e.due)]);
      rows.push([]);
      rows.push(['Neste møte', fmtDue(rep.meetings.next_meeting)]);
      rows.push(['Demo av resultater', fmtDue(rep.meetings.demo)]);
      rows.push(['Deling med Consulting', rep.meetings.share || '']);
      return file(csv(rows), 'text/csv', `handlingsplan-${stamp}.csv`);
    }
    const ownQ = questions.filter((x) => x.kind === 'ownership');
    if (format === 'plan' && ownQ.length) {
      const rows = [['Tiltak', 'Mål', 'Eier', 'Status', 'Første steg', 'Frist', 'Ferdig når', 'Spredning', 'Timer per uke', 'Par']];
      for (const oq of ownQ) {
        const srcQ = questions.find((x) => x.id === oq.source_question_id);
        const cards = srcQ ? actionCards(srcQ, all).cards : [];
        for (const r of ownershipRows(oq, all)) {
          const c = cards.find((x) => x.id === r.id) || { fields: {} };
          rows.push([r.tiltak, r.goal, r.owner, r.status === 'parked' ? 'Parkert' : r.owner ? 'Aktiv' : 'Ikke fordelt', r.first_step, fmtDue(r.due), c.fields.done_when || '', c.fields.spread || '', c.fields.hours || '', c.owner || '']);
        }
      }
      return file(csv(rows), 'text/csv', `handlingsplan-${stamp}.csv`);
    }
    if (format === 'plan') {
      const rows = [['Oppgave', 'Tiltak', 'Hovedansvarlig', 'Ansvar bekreftet', 'Bidragsytere', 'Første steg', 'Frist', 'Ønsket resultat']];
      for (const q of questions.filter((x) => x.kind === 'plan')) {
        for (const p of planRows(q, responses, all.plan, all.volunteers)) {
          rows.push([p.task, p.link || '', p.owner, p.owner_confirmed ? 'Ja' : 'Nei', p.contributors, p.first_step, fmtDate(p.due_date), p.outcome]);
        }
      }
      return file(csv(rows), 'text/csv', `handlingsplan-${stamp}.csv`);
    }

    const ordered = [];
    for (const cat of categories) {
      for (const qu of questions.filter((x) => x.category_id === cat.id && x.kind === 'text')) {
        const rs = visible(responses, qu.id).sort(
          (a, b) => groupOrder(a.group_name) - groupOrder(b.group_name) || String(a.created_at).localeCompare(String(b.created_at))
        );
        ordered.push({ cat, qu, rs });
      }
    }

    if (format === 'csv') {
      const rows = [['Kategori', 'Spørsmål', 'Gruppe', 'Navn', 'Svar', 'Knyttet til', 'Stemmer', 'Tatt med videre', 'Tidspunkt']];
      for (const { cat, qu, rs } of ordered) {
        for (const x of rs) {
          rows.push([
            cat.title,
            qu.text,
            x.group_name,
            x.author || '',
            x.answer,
            x.link_response_id ? textOf(x.link_response_id) : '',
            voteCount[x.id] || 0,
            x.selected || x.confirmed ? 'Ja' : '',
            fmtTime(x.created_at),
          ]);
        }
      }
      return file(csv(rows), 'text/csv', `workshop-svar-${stamp}.csv`);
    }

    // Markdown: resultatsiden først, deretter alle svar
    let md = `# ${WORKSHOP.title}\n\nEksportert ${fmtTime(new Date().toISOString())}.\n`;
    if (questions.some((x) => ['sortboard', 'areaboard', 'plan30'].includes(x.kind))) md += `\n# Sluttrapport\n${reportMd(report(all))}`;
    md += '\n## Resultat\n';
    for (const sec of summary(all, null)) {
      md += `\n### ${sec.title}\n`;
      if (sec.type === 'ownership') {
        md += '\n| Tiltak | Mål | Eier | Første steg | Frist |\n|---|---|---|---|---|\n';
        for (const r of sec.rows) {
          md += `| ${[r.tiltak, r.goal, r.status === 'parked' ? 'Parkert' : r.owner, r.first_step, fmtDue(r.due)].map((c) => oneLine(c).replace(/\|/g, '/')).join(' | ')} |\n`;
        }
        continue;
      }
      if (sec.type === 'plan') {
        if (!sec.rows.length) md += '\n(Ingen oppgaver)\n';
        else {
          md += '\n| Oppgave | Ansvarlig | Bidragsytere | Første steg | Frist | Ønsket resultat |\n|---|---|---|---|---|---|\n';
          for (const p of sec.rows) {
            const cells = [p.task, p.owner + (p.owner && !p.owner_confirmed ? ' (ikke bekreftet)' : ''), p.contributors, p.first_step, fmtDate(p.due_date), p.outcome];
            md += `| ${cells.map((c) => oneLine(c).replace(/\|/g, '/')).join(' | ')} |\n`;
          }
        }
        continue;
      }
      if (!sec.items.length) md += '\n(Ingen ennå)\n';
      if (sec.provisional && sec.items.length) md += '\nForeløpig rangering etter stemmer. Verten har ikke bekreftet utvalget.\n';
      md += '\n';
      for (const i of sec.items) {
        const extra = [i.link ? `støtter: ${oneLine(i.link)}` : '', i.note ? oneLine(i.note) : '', typeof i.votes === 'number' ? `${i.votes} stemmer` : ''].filter(Boolean).join(', ');
        md += `- ${oneLine(i.text)}${extra ? ` (${extra})` : ''}\n`;
      }
    }

    md += '\n## Alle svar\n';
    let lastCat = null;
    for (const { cat, qu, rs } of ordered) {
      if (cat.id !== lastCat) {
        md += `\n### ${cat.title}\n`;
        lastCat = cat.id;
      }
      md += `\n#### ${qu.text}\n`;
      if (!rs.length) {
        md += '\n(Ingen svar)\n';
        continue;
      }
      let lastGroup = null;
      for (const x of rs) {
        if (x.group_name !== lastGroup) {
          md += `\n**${x.group_name}**\n\n`;
          lastGroup = x.group_name;
        }
        const extra = [x.author, x.link_response_id ? `knyttet til: ${oneLine(textOf(x.link_response_id))}` : ''].filter(Boolean).join(', ');
        md += `- ${oneLine(x.answer)}${extra ? ` (${extra})` : ''}\n`;
      }
    }
    return file(md, 'text/markdown', `workshop-svar-${stamp}.md`);
  } catch (e) {
    return fail(e);
  }
}
