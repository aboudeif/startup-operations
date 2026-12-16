# Startup Operations

## Master Product & Technical Development Roadmap

Baseline: v1.1.2 (M10 / Release A delivered); final: v2.0.0 (Release G)
Product Direction: Startup Operations Workspace
Architecture Direction: Local-first, Modular, Desktop + Web
Status: COMPLETE — M10–M20 delivered (Release A = M10, v1.1.0; B = M11–M12, v1.2.0; C = M13, v1.3.0; D = M14–M15, v1.4.0; E = M16–M17, v1.5.0; F = M18–M19, v1.6.0; G = M20, v2.0.0). Final comprehensive verification (§6/§10) passed at M20; see docs/TESTING.md and docs/RELEASE_2.0.0.md.

---

## 1. Product Vision

تحويل Startup Operations من أداة لتصميم وتوثيق وتحليل العمليات التشغيلية إلى بيئة عمل متكاملة لإدارة الشركة الناشئة وتشغيلها ومتابعة أدائها وتطويرها.

يجب أن يستطيع المستخدم إدارة الشركة من خلال مساحة عمل واحدة تشمل:

- Business Profile & Startup Context.
- Products, Services & Value Proposition.
- Operating Model & Value Chain.
- Activities & Operational Metrics.
- Roles & Responsibilities.
- SOPs & Knowledge Management.
- Tasks & Daily Operations.
- Contacts & Business Relationships.
- 5S & Continuous Improvement.
- Operational History & Performance.
- Live Roadmap.
- Unified Operational Calendar.
- Operational Reports & Intelligence.
- Secure Business Document Storage.

الهدف النهائي هو وجود علاقة واضحة بين التخطيط والتنفيذ والنتائج؛ بحيث لا تكون البيانات مجرد توثيق ثابت، وإنما تمثل الحالة التشغيلية الفعلية للشركة.

## 2. Product & Architecture Principles

### 2.1 Local-first

- يعمل التطبيق بالكامل دون الحاجة إلى Backend.
- تخزين البيانات محليًا.
- لا يتطلب إنشاء حساب أو اتصالًا دائمًا بالإنترنت.
- يدعم Web وDesktop.
- يحتفظ المستخدم بالتحكم في بياناته ونسخه الاحتياطية.

### 2.2 Multi-Startup Architecture

- دعم إدارة أكثر من Startup.
- لكل Startup مساحة عمل مستقلة.
- عدم اختلاط البيانات بين الشركات.
- إمكانية التبديل بين مساحات العمل.
- دعم موارد مشتركة بين الشركات مستقبلًا، مثل جهات الاتصال، عند اختيار المستخدم لذلك.

### 2.3 Single Source of Truth

كل معلومة يجب أن يكون لها مصدر بيانات أساسي واحد.

مثال:

- Task لها موعد استحقاق واحد، يظهر في Tasks وCalendar وActivity.
- Activity لها Flow Map واحدة مرتبطة بإصدار محدد.
- Role له تعريف مركزي، ويظهر في كل الأنشطة التي يشارك فيها.
- 5S Improvement Action يحتفظ بعلاقته بالنشاط الأصلي.
- Roadmap وCalendar يعرضان البيانات الأصلية ولا ينشئان نسخًا منفصلة منها.

### 2.4 Modular Architecture

يجب فصل المكونات وظيفيًا مع الحفاظ على العلاقات بينها، وتجنب إنشاء Modules متكررة تؤدي نفس الوظيفة.

### 2.5 Data Integrity & Recovery

- Versioned Storage Schema.
- Safe Migrations.
- Transaction-like Multi-document Operations.
- Automatic Backup Preservation.
- Recovery Mechanisms.
- Import / Export.
- Workspace-level Backup / Restore.

### 2.6 Future Extensibility

تصميم العلاقات والواجهات يسمح بإضافة:

- Cloud Synchronization.
- Multi-user Collaboration.
- External Calendar Integrations.
- AI-powered Operational Intelligence.

لكن لا يتم إدخال هذه الإمكانيات في المنتج الأساسي حاليًا دون قرار مستقل.

---

## 3. Development Roadmap

### M10 — Stabilization & Regression Recovery

الهدف: معالجة مشكلات الإصدار الحالي واستعادة جودة الوظائف والواجهات قبل إضافة Modules جديدة.

#### A. Flow Map

1. إصلاح Mouse Wheel Zoom بحيث لا يتعارض مع تمرير الصفحة.
2. تفعيل Zoom عند التفاعل داخل مساحة الماب فقط.
3. فصل Reset View عن Fit to Screen.
4. Reset View يعيد إعدادات العرض الافتراضية.
5. Fit to Screen يجعل كامل الرسم ظاهرًا داخل المساحة المتاحة.
6. عرض تفاصيل النود المختارة داخل الماب أو في لوحة جانبية واضحة مرتبطة بها.
7. إلغاء تحديد النود عند الضغط على مساحة فارغة.
8. إعادة جميع النود إلى حالتها الطبيعية عند إلغاء التحديد.
9. نقل Flow Map إلى أعلى صفحة التشغيل، أسفل المؤشرات الكلية مباشرة. **(Superseded 2026-12-16 by Abdullah's correction: Flow Map stays on the Reports page — its original page — at the top under the summary indicators, not on the Planner page. Shipped in v1.1.2; all other M10 Flow Map improvements kept.)**
10. مراجعة Zoom, Pan, Selection, Navigation وResponsive Behavior.

#### B. 5S UI Regression

مراجعة النسخة التي كانت موجودة حتى 27 أبريل ومقارنتها بالواجهة الحالية.

المطلوب:

- استعادة أحجام المكونات والتنسيقات والمسافات السابقة.
- مراجعة القوائم الطويلة وتقليل التمدد غير الضروري.
- مراجعة Due Date والحقول الجديدة وتحديد مدى ضرورتها ومكانها الصحيح.
- استعادة Drag and Drop.
- اختبار كل عمليات الإنشاء والتعديل والحذف والنقل.
- عدم إدخال تحسينات شكلية تؤدي إلى فقدان السلوك السابق.

يجب اعتبار نسخة 27 أبريل مرجعًا للمقارنة، وليس افتراض أن كل ما أضيف بعدها خطأ.

#### C. Desktop Fixes

- إصلاح روابط LinkedIn والتقييم.
- مراجعة External Link Handling في Tauri.
- فتح الروابط الخارجية باستخدام المتصفح الافتراضي.
- إصلاح أيقونة Windows.
- مراجعة ملفات ICO وإعدادات Tauri Bundling.
- اختبار أيقونة التطبيق في Installer وShortcut وقائمة البرامج.
- مراجعة أيقونات macOS وLinux أيضًا.

#### D. Existing Data Reliability Bugs

##### B-26 — React Hydration Mismatch

- مراجعة TanStack Start وSPA Shell.
- معالجة سبب React Hydration Error #418.
- عدم الاكتفاء بإخفاء الخطأ.

##### B-27 — Backup Preservation Failure

- عدم السماح بالكتابة فوق البيانات الأصلية عند فشل حفظ النسخة الاحتياطية.
- إظهار حالة Recovery واضحة.
- إضافة اختبارات فشل التخزين وQuota.

##### B-28 — Partial Workspace Restore

- تصميم Transaction-like Restore Protocol.
- حفظ البيانات الحالية قبل الاستبدال.
- استخدام Staging وManifest.
- توفير Rollback أو Recovery عند فشل أي خطوة.
- اختبار فشل استعادة كل مستند على حدة.

##### B-29 — Incorrect Save Status

- فصل حالة الحفظ لكل مستند.
- عدم إظهار Saved إذا كان أحد المستندات المطلوبة لم يتم حفظه بنجاح.

#### Acceptance Criteria

- جميع الوظائف الحالية تعمل دون Regression.
- Flow Map تتصرف بشكل صحيح.
- 5S تستعيد جودة واجهتها وسلوك Drag and Drop.
- Desktop Links والأيقونات تعمل.
- لا يمكن فقد البيانات بسبب فشل Backup أو Restore.
- CI وE2E وAccessibility وDesktop Builds ناجحة.

### M11 — Startup Context & Domain Model — DELIVERED (schema v6; Startup + Products tabs, industry templates, value-model chain)

Startup Profile (name/logo/industry/business model/stage/founding date/description/vision & mission/products & services/target segments/value proposition/objectives); Industry Templates (SaaS, E-commerce, Marketplace, Software Agency, Manufacturing, Professional Services, Education, Media & Content, Other/Custom) with suggested activities/roles/KPIs/processes, customizable; Product & Value Model: Product/Service → Value Proposition → Customer Outcome → Product Pillar → Activities; Core Domain Model relations (Startup, Product, Customer Segment, Pillar, Activity, Role, Task, Contact, SOP, Improvement Action, Roadmap Item, Calendar Event, Execution Record, Historical Snapshot). Acceptance: complete profile, customizable templates, clear product/value/activity relations, old workspace data unbroken, domain model documented.

### M12 — Multi-Startup Workspace & Secure Storage — DELIVERED (registry + namespaced isolation, per-startup backup/restore, AES-GCM vault with master password + recovery code, protected backups, SECURITY_MODEL.md)

Create/open/edit/delete (with confirmation) /switch startups, current startup clear, no data mixing, per-startup backup/restore. Internal secure storage for business/financial/legal/contract/product/SOP/report files; encryption, master password/key management, keys not stored unprotected beside data, protected backups, device-transfer recovery, password-loss consequences, threat model review. Acceptance: multi-startup isolation, file store/retrieve, testable encryption, safe backup/restore, migration from current workspace.

### M13 — Activity & Role Documentation — DELIVERED (schema v7; sectioned activity editor with fixed bottom bar, central Roles tab + generated description with sources, activity flow steps, minimal SOP records; docs/ACTIVITY_MODEL.md, docs/ROLE_MODEL.md)

Activity editor: description/objective/trigger/inputs/outputs/expected outcome/steps/metrics/related products/customer outcomes/roles/SOPs/tasks/flow map/dependencies/improvement actions; editor UX (sections, navigation, fixed bottom bar reaching available width, no overlap, save/cancel reachable all sizes). Central Role Documentation (name/purpose/responsibilities/skills/authority/reporting/related activities/inputs & outputs/handoffs/KPIs/SOPs); automatic role description generated from activities/responsibilities/flow maps/RACI/handoffs/outputs with source shown and manual edit. Activity Flow Map (start/end/actions/decisions/handoffs/inputs-outputs/responsible roles/dependencies) linked to activity/roles.

### M14 — Operational Tasks & Execution Management — DELIVERED (schema v8; Tasks tab with List/Board/Calendar/My Tasks/Overdue/Upcoming/By Activity/By Role/By Startup views, execution records with planned-vs-actual, daily/weekly routines + local reminders; docs/TASK_MODEL.md)

General Task module independent of 5S (title/description/status/priority/start/due/completion/assignee/related activity/product/roadmap/contact/dependencies/recurrence/attachments/checklist/comments); views List/Board/Calendar/My Tasks/Overdue/Upcoming/By Activity/By Role/By Startup. Activity execution records (start/end/executor/actual duration/cost/outcome/blockers/notes/handoffs), definition vs executions separated. Daily/weekly routines, recurring activities, checklists, reminders.

### M15 — Contacts & Relationship Management — DELIVERED (schema v9; Contacts tab with classification/search/profile/interaction history/Network Map, Role vs Contact separation; docs/CONTACT_MODEL.md)

Contact types (customers, potential, suppliers, partners, investors, stakeholders, mentors, advisors, employees, contractors, professional, custom); profile (name/organization/position/contact info/type/notes/interaction history/related activities/roles/tasks/products/companies); Network Map; Role vs Contact separation, contact linked to roles, holder changeable; local contacts are data, not login users.

### M16 — 5S & Continuous Improvement Integration — DELIVERED (schema v10; Improvement Actions in planner document, creation from activity/execution/bottleneck/Lean waste/performance/manual, before/after metric snapshots, source-deletion history preservation, 5S entity independent with no auto-sync; docs/FIVE_S.md)

Keep Sort/Set in Order/Shine/Standardize/Sustain + UI quality. Improvement Actions created from activity/execution/bottleneck/waste/performance issue (source/problem/objective/action/owner/priority/status/target/actual completion/expected & actual impact); activity shows improvements, 5S shows source, before/after metrics, history survives source deletion; 5S entity independent, no opaque auto-sync.

### M17 — Operational History & Audit Trail — DELIVERED (schema v11; commit-diff audit events + immutable snapshots, History tab timeline/execution history/historical performance, per-activity history in editor, restore old documentation/flow versions, audit vs execution separated, dedup/incomplete handling; docs/HISTORY_MODEL.md)

Per-activity history (creation/documentation/flow versions/role changes/execution/performance/task/improvement/handoff); execution history (who/when/result/duration/problems/handoff receiver/status); historical snapshots on important changes; startup timeline; historical performance (actual vs expected, trends, improvement results); snapshots immutable, audit events vs execution records separated, unified timestamps with local display, event source, duplicate/incomplete handling. Executor identity is recorded data, not authentication.

### M18 — Live Roadmap & Business Alignment — DELIVERED (schema v12; Roadmap tab with initiatives/milestones/expected outcomes, derived progress/status by user-chosen measurement rule, timeline, planned vs actual, M17 audit history; docs/ROADMAP_MODEL.md)

Objectives → Pillars → Products → Initiatives → Milestones → Activities → Tasks → Improvement Actions → Outcomes; live status from real data; timeline/milestones/progress/dependencies/planned vs actual/delayed/blocked/completed/history; progress rules linked to activities/tasks/outcomes with user-chosen measurement.

### M19 — Unified Operational Calendar — DELIVERED (schema v13; Calendar tab monthly/weekly/daily/agenda/timeline over all modules' source dates, drag-drop edits source, recurrence/reminders/time zones, ICS readiness; docs/CALENDAR_MODEL.md)

Events from activities/tasks/5S/roles/contacts/roadmap/SOPs/startup/performance; monthly/weekly/daily/agenda/timeline views; create event/task, drag reschedule, open source, overdue/upcoming, recurrence, reminders, time zones, filters, multi-link events. Calendar is a view over source data — no copies; editing updates source. Future Google/Outlook readiness without dependency.

### M20 — Operational Intelligence & Reporting — DELIVERED (schema v14; Dashboard landing tab + intelligence reports in Reports, root-cause field on Improvement Actions; docs/REPORTING.md)

Health score, activity health, task completion, bottlenecks, role workload, process efficiency, improvement progress; planned vs actual, cycle time, cost, trends, waste, 5S, handoff analytics; root-cause analysis; reports (overview/performance/activity/role/task/5S/roadmap/historical). Local rule-based analytics only; AI agents/recommendations stay in the future independent Startup Operations Intelligence Studio. No invented indicators; formulas explained; periods and sources shown. Dashboard per §5 (KPIs, Flow Map access via link — the map itself stays on Reports per Abdullah's correction, upcoming, overdue, active activities, bottlenecks, recent history, roadmap progress, improvement status); navigation reordered to the §5 IA with established labels kept (mapping in docs/REPORTING.md).

## 4. Cross-Module Integration Requirements

Mandatory examples: activity linked to product/role/SOP; task from activity appears in calendar; improvement from activity appears in 5S; contact linked to role/activity; execution updates history; flow change creates snapshot; activity update updates roadmap progress; milestone in calendar; calendar date change updates task; startup switching isolation; performance from historical executions; deleting linked source without losing history or orphan relations.

## 5. UX & Navigation Requirements

Proposed nav: Dashboard, Startup Profile, Products & Strategy, Operations, Activities, Roles, SOPs & Knowledge, Tasks, Contacts & Network, 5S & Improvements, Roadmap, Calendar, History, Reports, Documents & Storage, Settings. Dashboard: global KPIs, flow map, upcoming events, overdue tasks, active activities, bottlenecks, recent history, roadmap progress, improvement status — clear visual hierarchy, actionable, not giant crowded cards.

## 6. Quality & Testing Strategy

Per milestone: codebase audit, domain review, implementation plan, implementation, unit, integration, E2E, accessibility, desktop, migration & recovery tests, documentation, release readiness. Areas: data integrity, storage failure, backup/restore, migration, cross-module relations, snapshot integrity, calendar-source sync, drag & drop, flow interactions, multi-startup isolation, encryption & recovery, desktop external links, Windows icons, responsive, accessibility.

## 7. Documentation Requirements

PRODUCT_VISION, PRODUCT_REQUIREMENTS, MASTER_ROADMAP, DOMAIN_MODEL, ARCHITECTURE, DATA_FLOW, STORAGE_SCHEMA, SECURITY_MODEL, MIGRATION_STRATEGY, MODULE_INTEGRATION, ACTIVITY_MODEL, ROLE_MODEL, TASK_MODEL, CONTACT_MODEL, CALENDAR_MODEL, HISTORY_MODEL, ROADMAP_MODEL, TESTING_STRATEGY, BUG_REGISTER, USER_GUIDE, RELEASE_NOTES (.md). Update roadmap after each milestone with decisions/changes.

## 8. Release Strategy

Release A: M10 (v1.1.0). B: M11–M12 (v1.2.0). C: M13 (v1.3.0). D: M14–M15 (v1.4.0). E: M16–M17 (v1.5.0). F: M18–M19 (v1.6.0). G: M20 (v2.0.0 — major bump for the completed workspace vision; no breaking storage change, schema v1–v13 migrate losslessly to v14).

## 9. Project Boundaries

Startup Operations: company management, process design/documentation, activities/roles, tasks/execution, relationships, 5S/improvement, history, roadmap, calendar, local reports/analytics, company data storage. Intelligence Studio: independent future project (AI agents, intelligent recommendations, predictive analytics, external integrations, automated insights, cross-system intelligence). Keep independent; do not burden core.

## 10. Definition of Done

User can: manage multiple startups; define products/services/value; design operating model/value chain; create/document activities; create/link roles; understand flow/responsibilities/handoffs; document SOPs; manage daily/recurring tasks; record executions/results; manage contacts/relationships; run 5S linked to activities; review company/activity history and past state; link execution to roadmap; manage all dates from unified calendar; analyze performance/bottlenecks/improvements; store files securely; export/restore without loss.

**Execution Rule:** لا تبدأ تنفيذ Milestone جديد قبل مراجعة مخرجات المرحلة السابقة، واعتماد Domain Model والتغييرات في Storage Schema واختبارات التكامل الخاصة بها.
