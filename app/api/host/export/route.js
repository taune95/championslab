import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { fail } from '@/lib/http';
import { WORKSHOP } from '@/lib/config';

export const dynamic = 'force-dynamic';

const fmtTime = (iso) =>
  new Date(iso).toLocaleString('nb-NO', { timeZone: 'Europe/Oslo', dateStyle: 'short', timeStyle: 'short' });

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function groupOrder(name) {
  const i = WORKSHOP.groups.indexOf(name);
  return i === -1 ? 999 : i;
}

// Laster ned alle svar som Excel-vennlig CSV (format=csv) eller som Markdown (format=md)
export async function GET(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const format = new URL(req.url).searchParams.get('format') === 'md' ? 'md' : 'csv';

  try {
    const sb = db();
    const [c, q, r, v] = await Promise.all([
      sb.from('categories').select('*').order('sort_order').order('id'),
      sb.from('questions').select('*').order('sort_order').order('id'),
      sb.from('responses').select('*').order('created_at'),
      sb.from('votes').select('response_id,question_id,voter_id'),
    ]);
    const err = c.error || q.error || r.error || v.error;
    const voteCount = {};
    for (const x of v.data) voteCount[x.response_id] = (voteCount[x.response_id] || 0) + 1;
    const votersFor = (qid) => new Set(v.data.filter((x) => x.question_id === qid).map((x) => x.voter_id)).size;
    if (err) return fail(err);

    const stamp = new Date().toISOString().slice(0, 10);
    const rows = [];
    for (const cat of c.data) {
      for (const qu of q.data.filter((x) => x.category_id === cat.id)) {
        const rs = r.data
          .filter((x) => x.question_id === qu.id)
          .sort((a, b) => groupOrder(a.group_name) - groupOrder(b.group_name) || a.created_at.localeCompare(b.created_at));
        rows.push({ cat, qu, rs });
      }
    }

    if (format === 'csv') {
      const lines = [['Kategori', 'Spørsmål', 'Gruppe', 'Navn', 'Svar', 'Stemmer', 'Tidspunkt'].join(';')];
      for (const { cat, qu, rs } of rows) {
        for (const x of rs) {
          lines.push(
            [cat.title, qu.text, x.group_name, x.author || '', x.answer, voteCount[x.id] || 0, fmtTime(x.created_at)].map(csvCell).join(';')
          );
        }
      }
      // \uFEFF gjør at Excel leser æ, ø og å riktig
      return new Response('\uFEFF' + lines.join('\r\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="workshop-svar-${stamp}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    let md = `# ${WORKSHOP.title}\n\nSvar fra gruppene, eksportert ${fmtTime(new Date().toISOString())}.\n`;
    let lastCat = null;
    for (const { cat, qu, rs } of rows) {
      if (cat.id !== lastCat) {
        md += `\n## ${cat.title}\n`;
        lastCat = cat.id;
      }
      md += `\n### ${qu.text}\n`;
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
        const who = x.author ? ` (${x.author})` : '';
        md += `- ${x.answer.replace(/\s*\n\s*/g, ' ')}${who}\n`;
      }
      const voters = votersFor(qu.id);
      if (voters) {
        md += `\n**Prioritering** (${voters} ${voters === 1 ? 'person' : 'personer'} stemte)\n\n`;
        [...rs]
          .sort((a, b) => (voteCount[b.id] || 0) - (voteCount[a.id] || 0))
          .forEach((x, i) => {
            const n = voteCount[x.id] || 0;
            md += `${i + 1}. ${x.answer.replace(/\s*\n\s*/g, ' ')} (${x.group_name}): ${n} ${n === 1 ? 'stemme' : 'stemmer'}\n`;
          });
      }
    }

    return new Response(md, {
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="workshop-svar-${stamp}.md"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    return fail(e);
  }
}
