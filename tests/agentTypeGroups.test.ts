import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

// openspec `agent-type-groups`: agent types are in groups. The accountant sees
// the group only (one name, one description, whatever the flavour); the flavour
// name is shown on admin screens only; an accountant has at most one turned-on
// flavour of a group. The rule itself is checked against a database in
// tests/agentTypeGroupsDb.test.ts.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}

const { AGENT_TYPE_GROUPS, COLLECTOR_AGENT_TYPES, agentTypesOfGroup, groupOfAgentType, otherFlavoursOf } = await import('../src/agents/collectorTypes.js');
const { profileFor } = await import('../src/agents/shared/collectorProfile.js');
const { GROUP_INSTANCE_NAMES, defaultInstanceName } = await import('../src/db/queries/agentInstances.js');
const web = await import('../web/src/agents/groups.js');

const CAPITAL = 'declaration_of_capital';
const FORMLESS = 'capital_declaration_formless';
const ANNUAL = 'annual_report_assistant';
const WEB_SRC = fileURLToPath(new URL('../web/src', import.meta.url));

/** The Hebrew strings of the screens, read from the source: the file holds JSX, so a test cannot import it. */
const I18N = readFileSync(join(WEB_SRC, 'i18n.tsx'), 'utf8');
function str(key: string): string {
  const found = new RegExp(`^  ${key}: '([^']*)',`, 'm').exec(I18N);
  assert.ok(found, `i18n.tsx holds no plain string ${key}`);
  return found[1]!;
}
const t: Record<string, string> = Object.fromEntries(
  ['agentDeclarationOfCapitalName', 'agentDeclarationOfCapitalDesc', 'agentAnnualReportName', 'agentAnnualReportDesc', 'agentCapitalDeclarationFormlessName', 'agentCapitalDeclarationFormlessDesc', 'agentFlavourWithForm', 'agentFlavourFormless'].map(
    (key) => [key, str(key)],
  ),
);
const ui = (agentType: string, nameKey: string, descriptionKey: string) => ({ agentType, nameKey, descriptionKey });
const CAPITAL_UI = ui(CAPITAL, 'agentDeclarationOfCapitalName', 'agentDeclarationOfCapitalDesc');
const FORMLESS_UI = ui(FORMLESS, 'agentCapitalDeclarationFormlessName', 'agentCapitalDeclarationFormlessDesc');
const ANNUAL_UI = ui(ANNUAL, 'agentAnnualReportName', 'agentAnnualReportDesc');

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('the groups of agent types', () => {
  it('every collector type is in one group, and the group is what its profile collects for', () => {
    assert.deepEqual(Object.keys(AGENT_TYPE_GROUPS).sort(), [...COLLECTOR_AGENT_TYPES].sort());
    for (const agentType of COLLECTOR_AGENT_TYPES) assert.equal(AGENT_TYPE_GROUPS[agentType], profileFor(agentType)!.work, agentType);
    assert.equal(groupOfAgentType('tax_deadlines'), undefined);
    assert.equal(groupOfAgentType('constructor'), undefined);
  });

  it('the capital declaration group holds the two capital declaration types; the annual report is alone in its group', () => {
    assert.deepEqual(agentTypesOfGroup('capital_declaration'), [CAPITAL, FORMLESS]);
    assert.deepEqual(agentTypesOfGroup('annual_report'), [ANNUAL]);
    assert.deepEqual(otherFlavoursOf(CAPITAL), [FORMLESS]);
    assert.deepEqual(otherFlavoursOf(FORMLESS), [CAPITAL]);
    assert.deepEqual(otherFlavoursOf(ANNUAL), []);
    assert.deepEqual(otherFlavoursOf('tax_deadlines'), []);
  });

  it('a new agent gets the name of its group: the same for both capital declaration flavours', () => {
    assert.equal(defaultInstanceName(CAPITAL), 'הצהרת הון');
    assert.equal(defaultInstanceName(FORMLESS), 'הצהרת הון');
    assert.equal(defaultInstanceName(ANNUAL), 'דוח שנתי');
    assert.deepEqual(Object.keys(GROUP_INSTANCE_NAMES).sort(), [...new Set(Object.values(AGENT_TYPE_GROUPS))].sort());
    // No name an accountant sees tells the flavours apart.
    for (const name of Object.values(GROUP_INSTANCE_NAMES)) assert.ok(!name.includes('שאלון'), name);
    // A type with no group keeps its id, as before.
    assert.equal(defaultInstanceName('tax_deadlines'), 'tax_deadlines');
  });
});

describe('the groups on the screens', () => {
  it('the web names the same group for every type as the server', () => {
    assert.deepEqual(
      Object.fromEntries(Object.entries(web.AGENT_TYPE_GROUP).map(([agentType, entry]) => [agentType, entry.group])),
      { ...AGENT_TYPE_GROUPS },
    );
    assert.deepEqual(Object.keys(web.AGENT_GROUPS).sort(), Object.keys(GROUP_INSTANCE_NAMES).sort());
    // The name of a group on the screens is the name a new agent is stored with.
    for (const [group, { nameKey }] of Object.entries(web.AGENT_GROUPS)) assert.equal(str(nameKey), GROUP_INSTANCE_NAMES[group as keyof typeof GROUP_INSTANCE_NAMES], group);
  });

  it('every type of a group of several types has its own flavour name; a type alone in its group has none', () => {
    const byGroup = new Map<string, string[]>();
    for (const [agentType, { group }] of Object.entries(web.AGENT_TYPE_GROUP)) byGroup.set(group, [...(byGroup.get(group) ?? []), agentType]);
    for (const [group, types] of byGroup) {
      const names = types.map((agentType) => web.flavourName(agentType, t));
      if (types.length === 1) {
        assert.deepEqual(names, [null], `${group}: a type alone in its group has no flavour name`);
        continue;
      }
      for (const [i, name] of names.entries()) assert.ok(name, `${types[i]}: a flavour of ${group} with no flavour name`);
      assert.equal(new Set(names).size, names.length, `${group}: two flavours share a flavour name`);
    }
    assert.equal(web.flavourName(CAPITAL, t), 'עם שאלון');
    assert.equal(web.flavourName(FORMLESS, t), 'ללא שאלון');
    assert.equal(web.flavourName(ANNUAL, t), null);
  });

  it('the accountant: one name and one description for both flavours, with no word of a questionnaire', () => {
    assert.equal(web.groupName(CAPITAL_UI, t), 'הצהרת הון');
    assert.equal(web.groupName(FORMLESS_UI, t), 'הצהרת הון');
    assert.equal(web.groupDescription(FORMLESS_UI, t), web.groupDescription(CAPITAL_UI, t));
    assert.ok(!web.groupDescription(FORMLESS_UI, t).includes('שאלון'));
    // The own description of the formless type does speak of it: that text is for admin screens.
    assert.ok(t['agentCapitalDeclarationFormlessDesc']!.includes('שאלון'));
    assert.equal(web.groupName(ANNUAL_UI, t), 'דוח שנתי');
    assert.equal(web.groupDescription(ANNUAL_UI, t), t['agentAnnualReportDesc']);
  });

  it('the admin: the group name with the flavour name, and the stored name with the flavour name', () => {
    assert.equal(web.adminAgentTypeName(CAPITAL_UI, t), 'הצהרת הון · עם שאלון');
    assert.equal(web.adminAgentTypeName(FORMLESS_UI, t), 'הצהרת הון · ללא שאלון');
    assert.equal(web.adminAgentTypeName(ANNUAL_UI, t), 'דוח שנתי');
    assert.equal(web.adminAgentName('הצהרת הון', FORMLESS_UI, t), 'הצהרת הון · ללא שאלון');
    assert.equal(web.adminAgentName(null, FORMLESS_UI, t), 'הצהרת הון · ללא שאלון');
    assert.equal(web.adminAgentName('משרד כהן', CAPITAL_UI, t), 'משרד כהן · עם שאלון');
    assert.equal(web.adminAgentName('דוח שנתי', ANNUAL_UI, t), 'דוח שנתי');
    // A type in no group (a retired type of an old row) keeps its own name.
    assert.equal(web.adminAgentTypeName(ui('tax_deadlines', 'agentAnnualReportName', 'agentAnnualReportDesc'), t), 'דוח שנתי');
  });

  it('which flavour blocks a type, and which clients stay behind', () => {
    const agents = [
      { agentType: CAPITAL, enabled: true, clientCount: 12 },
      { agentType: ANNUAL, enabled: true, clientCount: 3 },
    ];
    assert.equal(web.flavourThatBlocks(FORMLESS, agents)?.agentType, CAPITAL);
    assert.equal(web.flavourThatBlocks(CAPITAL, agents), undefined);
    assert.equal(web.flavourThatBlocks(ANNUAL, agents), undefined);
    assert.deepEqual(web.flavoursLeftBehind(FORMLESS, agents), []);

    const switched = [
      { agentType: CAPITAL, enabled: false, clientCount: 12 },
      { agentType: ANNUAL, enabled: false, clientCount: 3 },
    ];
    assert.equal(web.flavourThatBlocks(FORMLESS, switched), undefined);
    assert.deepEqual(web.flavoursLeftBehind(FORMLESS, switched).map((a) => [a.agentType, a.clientCount]), [[CAPITAL, 12]]);
    // A turned-off flavour with no client leaves nothing behind.
    assert.deepEqual(web.flavoursLeftBehind(FORMLESS, [{ agentType: CAPITAL, enabled: false, clientCount: 0 }]), []);
    assert.deepEqual(web.flavoursLeftBehind(ANNUAL, switched), []);
  });
});

describe('the flavour is shown on admin screens only', () => {
  const ADMIN_ONLY = /\b(flavourName|adminAgentTypeName|adminAgentName|flavourThatBlocks|flavoursLeftBehind|flavourNameKey|agentFlavour\w+|adminFlavour\w+|FlavourNotes|FlavourClientsNote)\b/;
  // The files that may name a flavour: the admin screens, the file that defines the helpers, and the strings.
  const allowed = (path: string): boolean => {
    const rel = relative(WEB_SRC, path).replaceAll('\\', '/');
    return rel.startsWith('components/admin/') || rel === 'agents/groups.ts' || rel === 'i18n.tsx';
  };

  it('no screen outside the admin folder reads a flavour name or an admin name of an agent', () => {
    for (const path of filesUnder(WEB_SRC)) {
      if (allowed(path)) continue;
      const found = ADMIN_ONLY.exec(readFileSync(path, 'utf8'));
      assert.equal(found, null, `${relative(WEB_SRC, path)} uses ${found?.[0]}: a flavour is shown on admin screens only`);
    }
  });

  it('no screen outside the admin folder shows the own name or description of an agent type', () => {
    for (const path of filesUnder(WEB_SRC)) {
      if (allowed(path)) continue;
      const found = /\.(nameKey|descriptionKey)\]/.exec(readFileSync(path, 'utf8'));
      assert.equal(found, null, `${relative(WEB_SRC, path)} reads ${found?.[0]}: the accountant sees the stored name and the texts of the group`);
    }
  });

  it('the home screen of the accountant shows the stored name and the description of the group', () => {
    const home = readFileSync(join(WEB_SRC, 'components/AgentsHome.tsx'), 'utf8');
    assert.ok(home.includes('{agent.name}'));
    assert.ok(home.includes('groupDescription(ui, t)'));
  });
});

describe('the settings of an agent whose clients fill no form', () => {
  /** A string written on the line after its key. */
  function longStr(key: string): string {
    const found = new RegExp(`^  ${key}:\\r?\\n    '((?:[^'\\\\]|\\\\.)*)',`, 'm').exec(I18N);
    assert.ok(found, `i18n.tsx holds no string ${key}`);
    return found[1]!;
  }

  it('its texts of the boards, the board mapping, the kickoff and the test client name no questionnaire', () => {
    for (const key of ['sourcesBoardsDescKickoffNoForm', 'sourcesBoardMappingDescNoForm', 'sourcesKickoffDescNoForm', 'testClientLeadNoForm']) {
      assert.ok(!longStr(key).includes('שאלון'), `${key} speaks of a questionnaire`);
    }
    // The texts of the agent with the form do speak of it: the two sets are not one text.
    assert.ok(longStr('sourcesBoardsDescKickoff').includes('שאלון'));
  });

  it('the settings screen shows these texts when the agent has no form link', () => {
    const sources = readFileSync(join(WEB_SRC, 'components/ClientSourcesSettings.tsx'), 'utf8');
    assert.ok(sources.includes("withFormLink ? 'sourcesBoardsDescKickoff' : 'sourcesBoardsDescKickoffNoForm'"));
    assert.ok(sources.includes('withFormLink ? t.sourcesKickoffDescDeclaration : t.sourcesKickoffDescNoForm'));
    assert.ok(sources.includes('withFormLink ? t.sourcesBoardMappingDescDeclaration : t.sourcesBoardMappingDescNoForm'));
    const testClient = readFileSync(join(WEB_SRC, 'components/TestClientForm.tsx'), 'utf8');
    assert.ok(testClient.includes('withQuestionnaire ? t.testClientLead : t.testClientLeadNoForm'));
  });

  it('the formless capital declaration and the annual report are set with no form link and no questionnaire block', () => {
    for (const file of ['agents/capitalDeclarationFormless.tsx', 'agents/annualReport.tsx']) {
      const ui = readFileSync(join(WEB_SRC, file), 'utf8');
      assert.ok(ui.includes('withFormLink={false}'), `${file} offers the form link`);
      assert.ok(ui.includes('withQuestionnaire={false}'), `${file} shows the questionnaire block`);
    }
  });
});
