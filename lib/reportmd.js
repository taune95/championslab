import { fmtDue } from '@/lib/flow';

// Sluttrapporten som Markdown
export function reportMd(rep) {
  let md = '';
  if (rep.expectations?.length) {
    md += '\n## Prioriterte forventninger\n';
    for (const col of rep.expectations) {
      md += `\n### ${col.label}\n\n`;
      if (!col.items.length) md += '(Ingen markert)\n';
      for (const i of col.items) md += `- ${i.name}${i.details.length ? ` (${i.details.join(' / ')})` : ''}\n`;
    }
  }
  if (rep.hours) md += `\n## Timer per uke\n\nTil sammen ${rep.hours.total} timer per uke. ${rep.hours.per.map((p) => `${p.name}: ${p.hours}`).join(', ')}.\n`;
  if (rep.mandate) md += `\n## Mandat og ambisjon\n\n${rep.mandate}\n`;
  if (rep.areas?.length) {
    md += '\n## Prioriterte arbeidsområder\n\n';
    for (const a of rep.areas) md += `- **${a.name}**: ${a.representative}${a.people.length ? ` (${a.people.join(', ')})` : ''}\n`;
  }
  if (rep.experiments?.length) {
    md += '\n## Eksperimenter de neste 30 dagene\n';
    for (const e of rep.experiments) {
      md += `\n### ${e.label}: ${e.title}\n\n`;
      for (const b of e.blocks) md += `- ${b.label}: ${b.value}\n`;
      md += `- Eier: ${e.owner || 'Ikke satt'}\n- Første leveranse: ${e.deliverable || 'Ikke satt'}\n- Frist: ${fmtDue(e.due) || 'Ikke satt'}\n`;
    }
  }
  if (rep.meetings && Object.keys(rep.meetings).length) {
    md += `\n## Møteplan\n\n- Neste møte: ${fmtDue(rep.meetings.next_meeting) || 'Ikke satt'}\n- Demo av resultater: ${fmtDue(rep.meetings.demo) || 'Ikke satt'}\n- Deling med Consulting: ${rep.meetings.share || 'Ikke satt'}\n`;
  }
  if (rep.commitments?.length) {
    md += '\n## Forpliktelser før neste møte\n\n';
    for (const c of rep.commitments) md += `- **${c.name}**: ${c.text}\n`;
  }
  return md;
}

