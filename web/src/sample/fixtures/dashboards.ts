// Fictional data of one group of screens (openspec `visual-permissions`). See ./accountants.ts for the pattern.
// The dashboards tab and the screen of one dashboard (openspec `admin-dashboards`).
//
// The names of the creators are invented. The dashboards of the first creator
// are shown as the person's own (`canChange`), with the two controls that
// change a dashboard; the one of the other creator is shown without them, as
// every dashboard of another person is. The page of a dashboard is a fixed
// fictional file: in the sample the screen gives it to its frame itself
// (SampleState.dashboardPage), so no page is asked of the server, and the page
// holds its own numbers, so it asks the screen for no data.
import type { DashboardCard } from '../../api';
import type { Fixture } from '../sampleTransport';
import { daysAgo } from './people';

/** The dashboard the sample opens to show the controls of one dashboard (./../drawn/dashboards.ts). */
export const SAMPLE_DASHBOARD_ID = '00000000-0000-4000-8000-00000000d001';

const DASHBOARDS: DashboardCard[] = [
  {
    id: SAMPLE_DASHBOARD_ID,
    name: 'עלות המודלים לפי יום',
    description: 'העלות של כל יום בחודש האחרון, לפי שלב ולפי מודל.',
    sizeBytes: 48_210,
    createdBy: 'נועה לביא',
    createdAt: daysAgo(21, 9, 30),
    updatedAt: daysAgo(1, 16, 5),
    canChange: true,
  },
  {
    id: '00000000-0000-4000-8000-00000000d002',
    name: 'מסמכים שנאספו לכל לקוח',
    description: 'כמה מסמכים התבקשו, כמה נאספו וכמה אושרו.',
    sizeBytes: 61_904,
    createdBy: 'יואב כרמי',
    createdAt: daysAgo(12, 11, 0),
    updatedAt: daysAgo(4, 10, 40),
    canChange: false,
  },
  {
    id: '00000000-0000-4000-8000-00000000d003',
    name: 'הורדות מאתרים: הצלחות וכישלונות',
    description: null,
    sizeBytes: 35_377,
    createdBy: 'נועה לביא',
    createdAt: daysAgo(6, 14, 20),
    updatedAt: daysAgo(6, 14, 20),
    canChange: true,
  },
];

/** The page the frame of a dashboard shows in the sample. Invented numbers, no script, no request. */
export const SAMPLE_DASHBOARD_PAGE = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<title>עלות המודלים לפי יום</title>
<style>
  body { margin: 0; padding: 24px; font-family: system-ui, sans-serif; color: #1f2937; background: #fff; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  p { margin: 0 0 20px; color: #6b7280; font-size: 14px; }
  .bars { display: flex; align-items: flex-end; gap: 10px; height: 220px; border-bottom: 1px solid #e5e7eb; }
  .bar { flex: 1; background: #8b5cf6; border-radius: 6px 6px 0 0; }
  .days { display: flex; gap: 10px; margin-top: 6px; font-size: 12px; color: #6b7280; }
  .days span { flex: 1; text-align: center; }
</style>
</head>
<body>
<h1>עלות המודלים לפי יום</h1>
<p>נתונים בדויים, לדוגמה בלבד.</p>
<div class="bars">
  <div class="bar" style="height: 35%"></div>
  <div class="bar" style="height: 52%"></div>
  <div class="bar" style="height: 44%"></div>
  <div class="bar" style="height: 78%"></div>
  <div class="bar" style="height: 61%"></div>
  <div class="bar" style="height: 90%"></div>
  <div class="bar" style="height: 57%"></div>
</div>
<div class="days"><span>א</span><span>ב</span><span>ג</span><span>ד</span><span>ה</span><span>ו</span><span>ש</span></div>
</body>
</html>`;

export const DASHBOARDS_FIXTURES: Fixture[] = [
  { path: '/admin/dashboards', answer: { dashboards: DASHBOARDS } },
  {
    path: '/admin/dashboards/:id',
    reply: ({ params }) => {
      const dashboard = DASHBOARDS.find((card) => card.id === params['id']);
      return dashboard ? { dashboard } : undefined;
    },
  },
];
