// Lager en PowerPoint av svarene, bygget på BDOs offisielle norske presentasjonsmal.
// Malen (public/bdo-mal.pptx) har fire prototypeslides i fast rekkefølge:
//   1 forside, 2 kapitteldeler, 3 innhold med to tekstfelt, 4 avslutning med disclaimer.
// Generatoren kopierer prototypene, fyller inn tekst og fjerner originalene.

const SLIDE_CT = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const NOTES_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide';
const SLIDE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide';

// Plass i hver av de to tekstkolonnene (5,64 x 4,5 tommer, 14 pt)
const CHARS_PER_LINE = 55;
const LINES_PER_COLUMN = 18;

const esc = (s) =>
  String(s ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function para(text, { lvl = 0, sz, bold = false, color } = {}) {
  const fill = color ? `<a:solidFill><a:schemeClr val="${color}"/></a:solidFill>` : '';
  const size = sz ? ` sz="${sz}"` : '';
  return (
    `<a:p><a:pPr lvl="${lvl}"/><a:r><a:rPr lang="nb-NO"${size} b="${bold ? 1 : 0}" dirty="0">${fill}</a:rPr>` +
    `<a:t>${esc(text)}</a:t></a:r></a:p>`
  );
}

// Finner placeholder-figuren (p:sp) med gitt type eller idx
function findSp(xml, match) {
  const sps = xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || [];
  return sps.find((sp) => {
    const ph = sp.match(/<p:ph[^>]*>/);
    if (!ph) return false;
    if (match.type && !ph[0].includes(`type="${match.type}"`)) return false;
    if (match.idx && !ph[0].includes(`idx="${match.idx}"`)) return false;
    return true;
  });
}

function setText(xml, match, paras, xfrm) {
  const sp = findSp(xml, match);
  if (!sp) return xml;
  let next = sp.replace(/<p:txBody>[\s\S]*<\/p:txBody>/, '');
  next = next.replace('</p:sp>', `<p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody></p:sp>`);
  if (xfrm) {
    const [x, y, w, h] = xfrm.map((inch) => Math.round(inch * 914400));
    const xf = `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`;
    next = next.replace(/<p:spPr\/>|<p:spPr>([\s\S]*?)<\/p:spPr>/, (m, inner) =>
      `<p:spPr>${xf}${(inner || '').replace(/<a:xfrm>[\s\S]*?<\/a:xfrm>/, '')}</p:spPr>`
    );
  }
  return xml.replace(sp, next);
}

function removeSp(xml, match) {
  const sp = findSp(xml, match);
  return sp ? xml.replace(sp, '') : xml;
}

const linesFor = (text) => Math.max(1, Math.ceil(String(text).length / CHARS_PER_LINE));

// Fordeler gruppenes svar på kolonner. Store grupper deles over flere kolonner.
function packColumns(groupBlocks) {
  const columns = [];
  let col = [];
  let used = 0;
  const push = () => {
    if (col.length) columns.push(col);
    col = [];
    used = 0;
  };
  for (const { group, answers } of groupBlocks) {
    let headingDone = false;
    for (const a of answers) {
      const need = linesFor(a) + 0.4 + (headingDone ? 0 : 1.4);
      if (used + need > LINES_PER_COLUMN && used > 0) {
        push();
        if (headingDone) {
          col.push({ heading: `${group} (forts.)` });
          used += 1.4;
        }
      }
      if (!headingDone) {
        col.push({ heading: group });
        used += 1.4;
        headingDone = true;
      }
      col.push({ answer: a });
      used += linesFor(a) + 0.4;
    }
  }
  push();
  return columns;
}

function columnXml(items) {
  if (!items || !items.length) return para('', {});
  return items
    .map((it) =>
      it.heading ? para(it.heading, { sz: 1400, bold: true, color: 'tx2' }) : para(it.answer, { lvl: 1, sz: 1400 })
    )
    .join('');
}

/**
 * @param {*} JSZip  JSZip-klassen
 * @param {ArrayBuffer} template  innholdet i bdo-mal.pptx
 * @param {{title:string, dateText:string, groups:string[], categories:any[], responses:any[], votes?:any[]}} data
 * @returns {Promise<Blob|Uint8Array>}
 */
export async function buildDeck(JSZip, template, data, outputType = 'blob') {
  const zip = await JSZip.loadAsync(template);
  const presPath = 'ppt/presentation.xml';
  const relsPath = 'ppt/_rels/presentation.xml.rels';
  let pres = await zip.file(presPath).async('string');
  let rels = await zip.file(relsPath).async('string');
  let types = await zip.file('[Content_Types].xml').async('string');

  // Prototypene i rekkefølge
  const ids = [...pres.match(/<p:sldIdLst>([\s\S]*?)<\/p:sldIdLst>/)[1].matchAll(/r:id="([^"]+)"/g)].map((m) => m[1]);
  const protoPaths = ids.map((rid) => {
    const rel = rels.match(new RegExp(`<Relationship[^>]*Id="${rid}"[^>]*>`))[0];
    return 'ppt/' + rel.match(/Target="([^"]+)"/)[1];
  });
  const protos = [];
  for (const p of protoPaths) {
    const relFile = p.replace('slides/', 'slides/_rels/') + '.rels';
    protos.push({
      path: p,
      relPath: relFile,
      xml: await zip.file(p).async('string'),
      rels: await zip.file(relFile).async('string'),
    });
  }
  const [COVER, DIVIDER, CONTENT, CLOSING] = [0, 1, 2, 3];

  // Bygg slidelisten
  const slides = [];

  {
    let x = protos[COVER].xml;
    x = setText(x, { type: 'title' }, para(data.title, { sz: 3200 }), [0.53, 4.55, 3.88, 1.35]);
    x = setText(x, { type: 'subTitle' }, para('Svar fra gruppene'));
    x = setText(x, { idx: '11' }, para(data.dateText));
    x = setText(x, { idx: '13' }, para('BDO Advokater'));
    slides.push({ proto: COVER, xml: x });
  }

  const votes = data.votes || [];

  function addContentSlides(title, subtitle, columns) {
    const longTitle = title.length > 60;
    for (let i = 0; i < columns.length; i += 2) {
      let x = protos[CONTENT].xml;
      const cont = i > 0 ? ' (forts.)' : '';
      x = setText(x, { type: 'title' }, para(title + cont));
      if (longTitle) x = removeSp(x, { type: 'subTitle' });
      else x = setText(x, { type: 'subTitle' }, para(subtitle));
      // Lange titler bruker to linjer, så tekstfeltene flyttes litt ned
      const top = longTitle ? 2.2 : 2.05;
      x = setText(x, { idx: '13' }, columnXml(columns[i]), [0.83, top, 5.64, 6.7 - top]);
      if (columns[i + 1]) x = setText(x, { idx: '14' }, columnXml(columns[i + 1]), [6.86, top, 5.64, 6.7 - top]);
      else x = removeSp(x, { idx: '14' });
      slides.push({ proto: CONTENT, xml: x });
    }
  }

  const byQ = {};
  for (const r of data.responses) (byQ[r.question_id] ||= []).push(r);
  const order = (g) => {
    const i = data.groups.indexOf(g);
    return i === -1 ? 999 : i;
  };

  for (const cat of data.categories) {
    const answered = cat.questions.filter((q) => byQ[q.id]?.length);
    if (!answered.length) continue;

    let d = protos[DIVIDER].xml;
    d = setText(d, { type: 'title' }, para(cat.title, { sz: 3200 }), [0.53, 4.4, 3.88, 1.6]);
    d = removeSp(d, { type: 'subTitle' });
    slides.push({ proto: DIVIDER, xml: d });

    for (const q of answered) {
      const rs = [...byQ[q.id]].sort(
        (a, b) => order(a.group_name) - order(b.group_name) || a.created_at.localeCompare(b.created_at)
      );
      const blocks = [];
      for (const r of rs) {
        const last = blocks[blocks.length - 1];
        const text = r.author ? `${r.answer} (${r.author})` : r.answer;
        if (last && last.group === r.group_name) last.answers.push(text);
        else blocks.push({ group: r.group_name, answers: [text] });
      }
      const columns = packColumns(blocks);
      const groupCount = blocks.length;
      addContentSlides(
        q.text,
        `${cat.title}. ${rs.length} svar fra ${groupCount} ${groupCount === 1 ? 'gruppe' : 'grupper'}.`,
        columns
      );

      // Prioritering: egen slide med tiltakene rangert etter antall stemmer
      const qVotes = votes.filter((v) => v.question_id === q.id);
      if (qVotes.length) {
        const count = {};
        for (const v of qVotes) count[v.response_id] = (count[v.response_id] || 0) + 1;
        const voters = new Set(qVotes.map((v) => v.voter_id)).size;
        const ranked = [...rs].sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0));
        const rankedBlocks = ranked.map((r, i) => {
          const n = count[r.id] || 0;
          return { group: `${i + 1}. plass: ${n} ${n === 1 ? 'stemme' : 'stemmer'}`, answers: [`${r.answer} (${r.group_name})`] };
        });
        addContentSlides(
          `Prioritert: ${q.text}`,
          `${voters} ${voters === 1 ? 'person' : 'personer'} prioriterte tiltakene.`,
          packColumns(rankedBlocks)
        );
      }
    }
  }

  slides.push({ proto: CLOSING, xml: protos[CLOSING].xml });

  // Fjern prototypene og notatsiden som hører til dem
  for (const p of protos) {
    const notes = p.rels.match(new RegExp(`Type="${NOTES_REL}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Type="${NOTES_REL}"`));
    if (notes) {
      const np = 'ppt/' + (notes[1] || notes[2]).replace('../', '');
      zip.remove(np);
      zip.remove(np.replace('notesSlides/', 'notesSlides/_rels/') + '.rels');
      types = types.replace(new RegExp(`<Override PartName="/${np}"[^>]*/>`), '');
    }
    zip.remove(p.path);
    zip.remove(p.relPath);
    types = types.replace(new RegExp(`<Override PartName="/${p.path}"[^>]*/>`), '');
  }
  for (const rid of ids) rels = rels.replace(new RegExp(`<Relationship[^>]*Id="${rid}"[^>]*/>`), '');

  // Legg inn de nye slidene
  let sldIds = '';
  slides.forEach((s, i) => {
    const n = i + 1;
    const path = `ppt/slides/gen${n}.xml`;
    const slideRels = protos[s.proto].rels.replace(
      new RegExp(`<Relationship[^>]*Type="${NOTES_REL}"[^>]*/>`),
      ''
    );
    zip.file(path, s.xml);
    zip.file(`ppt/slides/_rels/gen${n}.xml.rels`, slideRels);
    types = types.replace('</Types>', `<Override PartName="/${path}" ContentType="${SLIDE_CT}"/></Types>`);
    rels = rels.replace('</Relationships>', `<Relationship Id="rIdGen${n}" Type="${SLIDE_REL}" Target="slides/gen${n}.xml"/></Relationships>`);
    sldIds += `<p:sldId id="${1000 + n}" r:id="rIdGen${n}"/>`;
  });
  pres = pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, `<p:sldIdLst>${sldIds}</p:sldIdLst>`);

  zip.file(presPath, pres);
  zip.file(relsPath, rels);
  zip.file('[Content_Types].xml', types);

  return zip.generateAsync({
    type: outputType,
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    compression: 'DEFLATE',
  });
}
