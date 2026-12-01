import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const legacyPath = 'assets/legacy-entry-BPTXTDxj.js';
const pdfPath = 'assets/pdfExport-CqsOXun7.js';
const faqPath = 'assets/handbookFaqs-CXXrTw14.js';
const targets = new Map([
  ['assets/Handbook-oNVh8eNo.js', 5],
  ['assets/MobileHandbook-W1RXNYSY.js', 3],
]);
const parse = (path, source) => ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const sha256 = data => createHash('sha256').update(data).digest('hex');

function sanitize(path, text, forbidden) {
  const tree = parse(path, text);
  const edits = [];
  let units = 0, clubs = 0, people = 0, founderActions = 0;
  const replace = (node, code) => edits.push([node.getStart(tree), node.end, code]);
  const remove = (node, code = '""') => {
    if (!ts.isStringLiteralLike(node)) throw Error('Unexpected legacy contact field');
    if (node.text) forbidden.add(node.text);
    replace(node, code);
  };
  function visit(node) {
    if (ts.isObjectLiteralExpression(node)) {
      const fields = new Map(node.properties.filter(ts.isPropertyAssignment)
        .map(property => [property.name.text, property.initializer]));
      const field = name => fields.get(name);
      if (field('name') && field('email') && field('loc') && field('phone')) {
        // Fourth unit phone and sixteenth club email have inadequate publication evidence.
        if (++units === 4) remove(field('phone'));
      }
      if (field('name') && field('manager') && field('email') && field('link')) {
        if (++clubs === 16) remove(field('email'));
        remove(field('link'));
      }
      if (field('name') && field('role') && field('fb') && field('phone') && field('email')) {
        people++;
        for (const name of ['name', 'email', 'phone', 'fb']) {
          const value = field(name);
          if (!ts.isStringLiteralLike(value)) throw Error('Unexpected legacy team field');
          forbidden.add(value.text);
        }
        const label = people === 1 ? 'Đội ngũ HUB Planner' : 'Cộng tác viên';
        replace(node, JSON.stringify({ name: label, role: 'Hỗ trợ ứng dụng', isPlaceholder: people !== 1 }));
        return;
      }
      const href = field('href');
      if (href && ts.isCallExpression(node.parent)) {
        // The pinned v478 builds use a for the founder and t for collaborator cards.
        const text = href.getText(tree);
        if (text === 'a.fb' || text === '\u0060tel:\u0024{a.phone}\u0060') {
          replace(node.parent, 'null');
          founderActions++;
          return;
        }
        if (text === '\u0060mailto:\u0024{a.email}\u0060') {
          replace(href, '"/handbook/feedback"');
          founderActions++;
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  if (units !== 14 || clubs !== 41 || people !== targets.get(path) || founderActions !== 3 || tree.parseDiagnostics.length) {
    throw Error('Unexpected legacy Handbook shape');
  }
  for (const [start, end, code] of edits.sort((a, b) => b[0] - a[0])) {
    text = text.slice(0, start) + code + text.slice(end);
  }
  if (parse(path, text).parseDiagnostics.length) throw Error('Invalid derived module');
  return text;
}

const feedbackCopy = new Map([
  ["Gửi tài liệu qua Zalo để được hỗ trợ kiểm tra mức độ trùng lặp nội dung bằng Turnitin.", "Gửi phản hồi để được hướng dẫn kiểm tra mức độ trùng lặp bằng Turnitin. Biểu mẫu chỉ nhận văn bản."],
  ["Liên hệ Zalo để duyệt", "Gửi phản hồi"],
  ["Liên hệ Zalo", "Gửi phản hồi"],
  ["Zalo hỗ trợ", "Kênh hỗ trợ"],
  ["Gửi file qua Zalo", "Gửi phản hồi"],
  ["Gửi tài liệu cần kiểm tra và yêu cầu cụ thể nếu có.", "Mô tả tài liệu và yêu cầu kiểm tra. Biểu mẫu không nhận tệp."],
  ["Gửi tài liệu cần kiểm tra.", "Mô tả tài liệu và yêu cầu kiểm tra. Biểu mẫu không nhận tệp."],
  ["Chờ kiểm tra", "Chờ hướng dẫn"],
  ["Team tiếp nhận file và xử lý theo lượt.", "Đội ngũ tiếp nhận phản hồi theo lượt."],
  ["Nhận kết quả", "Theo dõi phản hồi"],
  ["Kết quả được gửi lại qua Zalo để bạn tiện theo dõi.", "Theo dõi hướng dẫn trong mục Hỗ trợ."],
  ["Kết quả được gửi lại qua Zalo.", "Theo dõi hướng dẫn trong mục Hỗ trợ."],
  ["Nhập thông tin bên dưới trước, sau đó liên hệ Zalo để được duyệt và hướng dẫn nhận mail HUB.", "Lưu đăng ký bên dưới, sau đó gửi phản hồi kèm mã yêu cầu để được hướng dẫn."],
  ["Tiếp tục liên hệ Zalo để được duyệt.", "Gửi phản hồi kèm mã yêu cầu để được hướng dẫn."],
  ["Nhập thông tin sinh viên để team lưu yêu cầu và duyệt qua Zalo.", "Lưu thông tin đăng ký trước khi gửi phản hồi kèm mã yêu cầu."],
  ["Đã lưu thông tin đăng ký. Bạn có thể sao chép thông tin và liên hệ Zalo để được duyệt.", "Đã lưu thông tin đăng ký. Gửi phản hồi kèm mã yêu cầu để được hướng dẫn."],
  ["Yêu cầu được kiểm tra theo lượt. Sau khi lưu thông tin, hãy nhắn Zalo kèm nội dung đã sao chép để được duyệt.", "Yêu cầu được kiểm tra theo lượt. Sau khi lưu thông tin, hãy gửi phản hồi kèm mã yêu cầu."],
]);

function rewriteFeedbackCopy(path, body) {
  const tree = parse(path, body);
  const edits = [];
  function visit(node) {
    if (ts.isStringLiteralLike(node)) {
      const text = node.text;
      const key = text.trim().replace(/^\. /, '');
      const updated = feedbackCopy.get(key);
      if (updated) {
        const offset = text.indexOf(key);
        edits.push([node.getStart(tree), node.end,
          JSON.stringify(text.slice(0, offset) + updated + text.slice(offset + key.length))]);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  if (edits.length !== 14 || tree.parseDiagnostics.length) {
    throw Error('Unexpected legacy feedback copy in ' + path + ' (' + edits.length + ' edits)');
  }
  for (const [start, end, replacement] of edits.reverse()) {
    body = body.slice(0, start) + replacement + body.slice(end);
  }
  return body;
}

function references(path, contents) {
  const refs = new Set();
  const add = value => {
    if (!/^(?:\/?assets\/|\.\/)[\w.@+-]+-[A-Za-z0-9_-]{8}\.(?:m?js|css|woff2?)$/.test(value)) return;
    refs.add(value.startsWith('./') ? posix.join(posix.dirname(path), value) : value.replace(/^\//, ''));
  };
  if (/\.m?js$/.test(path)) {
    const tree = parse(path, contents);
    const visit = node => {
      if (ts.isStringLiteralLike(node)) add(node.text);
      ts.forEachChild(node, visit);
    };
    visit(tree);
  } else if (path.endsWith('.css')) {
    for (const match of contents.matchAll(/url\(\s*['"]?([^\s'")]+)['"]?\s*\)/g)) add(match[1]);
  }
  return [...refs].sort();
}

export function derive(files) {
  const revisions = {};
  const redirects = {};
  const forbidden = new Set();
  for (const source of targets.keys()) {
    let body = sanitize(source, files[source], forbidden);
    const ast = parse(source, body);
    const edits = [];
    function visitSupport(node) {
      if (ts.isStringLiteralLike(node) && [...forbidden].some(value => node.text.includes(value))) {
        const field = ts.isPropertyAssignment(node.parent) && node.parent.name.text;
        const text = { href: '/handbook/feedback', children: 'Góp ý & Phản hồi', sub: 'Hướng dẫn và liên hệ hỗ trợ' }[field];
        if (!text) throw Error('Unexpected Handbook support reference');
        edits.push([node.getStart(ast), node.end, JSON.stringify(text)]);
      }
      ts.forEachChild(node, visitSupport);
    }
    visitSupport(ast);
    if (edits.length !== (targets.get(source) === 5 ? 3 : 5)) throw Error('Unexpected Handbook support inventory');
    for (const [start, end, replacement] of edits.reverse()) {
      body = body.slice(0, start) + replacement + body.slice(end);
    }
    body = rewriteFeedbackCopy(source, body);
    const contactCopy = parse(source, body);
    const sourceLabels = [];
    function visitContactCopy(node) {
      if (ts.isStringLiteralLike(node) && node.text === 'Thông tin liên hệ các phòng ban') {
        sourceLabels.push(node);
      }
      ts.forEachChild(node, visitContactCopy);
    }
    visitContactCopy(contactCopy);
    if (sourceLabels.length !== 1) throw Error('Unexpected Handbook contact label');
    const [sourceLabel] = sourceLabels;
    body = body.slice(0, sourceLabel.getStart(contactCopy))
      + JSON.stringify("Nguồn bốn đầu mối: Cẩm nang sinh viên HUB 2025–2026, trang 63.") + body.slice(sourceLabel.end);
    const path = 'assets/' + basename(source).replace(/-[A-Za-z0-9_-]{8}\.js$/, '-privacy-' + sha256(body).slice(0, 8) + '.js');
    revisions[path] = body;
    redirects[source] = path;
  }

  const faq = files[faqPath];
  const ast = parse(faqPath, faq);
  const replacements = [];
  function visitFaq(node) {
    if (ts.isStringLiteralLike(node) && [...forbidden].some(value => node.text.includes(value))) {
      const firstSentence = node.text.split('. ')[0];
      if (firstSentence === node.text || [...forbidden].some(value => firstSentence.includes(value))) {
        throw Error('Unexpected FAQ contact reference');
      }
      replacements.push([node.getStart(ast), node.end, JSON.stringify(
        firstSentence + '. Nếu cần hỗ trợ, gửi tại mục Góp ý & Phản hồi trong Sổ tay.'
      )]);
    }
    ts.forEachChild(node, visitFaq);
  }
  visitFaq(ast);
  if (replacements.length !== 1 || ast.parseDiagnostics.length) throw Error('Unexpected FAQ inventory');
  const [start, end, clean] = replacements[0];
  const faqBody = faq.slice(0, start) + clean + faq.slice(end);
  const faqTarget = 'assets/handbookFaqs-privacy-' + sha256(faqBody).slice(0, 8) + '.js';
  revisions[faqTarget] = faqBody;
  redirects[faqPath] = faqTarget;

  const legacy = files[legacyPath];
  const legacyAst = parse(legacyPath, legacy);
  const legacyEdits = [];
  function visitLegacy(node) {
    if (ts.isStringLiteralLike(node) && [...forbidden].some(value => node.text.includes(value))) {
      if (!/@/.test(node.text)) throw Error('Unexpected legacy support reference');
      const replacement = node.text.startsWith('mailto:') ? '/handbook/feedback'
        : node.text.includes(' ') ? 'Gửi yêu cầu tại mục Góp ý & Phản hồi trong Sổ tay.'
        : 'Góp ý & Phản hồi';
      legacyEdits.push([node.getStart(legacyAst), node.end, JSON.stringify(replacement)]);
    }
    ts.forEachChild(node, visitLegacy);
  }
  visitLegacy(legacyAst);
  if (legacyEdits.length !== 3 || legacyAst.parseDiagnostics.length) throw Error('Unexpected legacy support inventory');
  let legacyBody = legacy;
  for (const [start, end, value] of legacyEdits.reverse()) {
    legacyBody = legacyBody.slice(0, start) + value + legacyBody.slice(end);
  }
  const legacyTarget = 'assets/legacy-entry-privacy-' + sha256(legacyBody).slice(0, 8) + '.js';
  revisions[legacyTarget] = legacyBody;
  redirects[legacyPath] = legacyTarget;

  const pdf = files[pdfPath];
  const pdfAst = parse(pdfPath, pdf);
  const pdfEdits = [];
  function visitPdf(node) {
    if (ts.isStringLiteralLike(node) && forbidden.has(node.text)) {
      pdfEdits.push([node.getStart(pdfAst), node.end, '"HUB Planner"']);
    }
    ts.forEachChild(node, visitPdf);
  }
  visitPdf(pdfAst);
  if (pdfEdits.length !== 1 || pdfAst.parseDiagnostics.length) throw Error('Unexpected PDF attribution inventory');
  const [pdfStart, pdfEnd, pdfAttribution] = pdfEdits[0];
  const pdfBody = pdf.slice(0, pdfStart) + pdfAttribution + pdf.slice(pdfEnd);
  const pdfTarget = 'assets/pdfExport-privacy-' + sha256(pdfBody).slice(0, 8) + '.js';
  revisions[pdfTarget] = pdfBody;
  redirects[pdfPath] = pdfTarget;

  const inventory = new Set([...Object.keys(files).filter(path => !Object.hasOwn(redirects, path)), ...Object.keys(revisions)]);
  const edges = [];
  for (const [path, body] of Object.entries({ ...files, ...revisions })) {
    if (Object.hasOwn(redirects, path) || body === null) continue;
    for (const ref of references(path, body)) {
      if (!(inventory.has(ref) || (redirects[ref] && inventory.has(redirects[ref])))) {
        throw Error('Reference outside the retained inventory: ' + ref);
      }
      edges.push([path, ref]);
    }
  }
  // Check the new modules against their source module interfaces.
  for (const [source, path] of Object.entries(redirects)) {
    if (JSON.stringify(references(source, files[source])) !== JSON.stringify(references(path, revisions[path]))) {
      throw Error('Legacy module dependencies changed');
    }
  }
  return { revisions, redirects, edges, forbidden: [...forbidden].filter(Boolean) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const { forbidden, ...result } = derive(input);
    for (const [path, data] of Object.entries({ ...input, ...result.revisions })) {
      if (Object.hasOwn(result.redirects, path)) continue;
      if (data !== null && forbidden.some(value => data.includes(value))) throw Error('Restricted legacy value remains: ' + path);
    }
    process.stdout.write(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
