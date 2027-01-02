// Where the three parts stand that explain the garden: the flow in the docs, the numbers in the sheet, the screens in FigCraft.
const repo = 'github.com/wisjoycomm/life-gamification/blob/main';
export const docs = `${repo}/.docs/focus-garden-flow.md`;
export const sheet = 'claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF';
/** One line of text, because the nodes of the design file hold no links. */
export const refLine = ([part, ...code], tab) => [`Docs: focus-garden-flow.md#${part}`, `Code: ${code.map((path) => /^(web|server)\//.test(path) ? path : `web/src/${path}`).join(', ')}`, tab && `Sheet: ${tab}`].filter(Boolean).join('   ·   ');
export const linksLine = `Luật và luồng: ${docs}      Con số: ${sheet}      Code: ${repo.replace('/blob/main', '')}`;
