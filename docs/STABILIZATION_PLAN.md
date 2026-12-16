# Startup Operations — Master Stabilization & Development Plan

Repository: "aboudeif/startup-operations"
Current release: "v1.0.0" (at plan start)
Product: Startup Operations / Startup Planner
Architecture: Local-first Web + Desktop (Tauri 2)

> **Status: COMPLETE (2026-12-16).** Milestones M0–M9 (Phases 0–10)
> were executed in separate branches/PRs with green CI and merged to
> `main`, ending in the stable **v1.1.0** release (desktop installers
> for Windows/macOS/Linux + `SHA256SUMS.txt`). Release criteria
> verification and known limitations: `docs/RELEASE_1.1.0.md`. Bug
> register end state: B-01–B-25 fixed, B-26 (P3) open as a known
> limitation, no P0/P1 open. The plan text below is preserved as
> written; the execution amendment is at the end of this file. The
> Intelligence Studio fork (Section 5) was not started — it remains a
> separate future decision now that the stable release exists.

---

## 1. Product Scope

المشروع الحالي هدفه مساعدة مؤسس الشركة على تصميم طريقة تشغيل شركته، وتوثيق الأنشطة والمسؤوليات، وفهم العلاقات بين العمليات، وإدارة التحسين المستمر.

النطاق الأساسي اللي لازم نحافظ عليه:

1. Value Chain / Operating Lanes.
2. Activities and Operational Metrics.
3. RACI Role Assignments.
4. Subtasks and Handoff Documentation.
5. Operations Flow Map.
6. Bottleneck Detection and Reports.
7. Lean Waste Analysis.
8. 5S Management.
9. Local Data Management and Backup.
10. Web and Desktop Applications.

مبدأ معماري أساسي: يظل المنتج Local-first، بدون Backend أو حسابات أو اشتراط اتصال بالإنترنت لتشغيل الوظائف الأساسية.

مش هنضيف AI أو Collaboration أو Financial Management أو Startup Intelligence كميزات داخل الإصدار الحالي لمجرد توسيع نطاقه.

هنحافظ على فصل المنتج الحالي عن مشروع Startup Operations Intelligence Studio، اللي هيتم تطويره لاحقًا على Fork مستقل بعد استقرار النسخة الأساسية.

---

## 2. Development Principles

- Data integrity قبل إضافة الوظائف الجديدة.
- كل Domain Logic يكون مستقل عن مكونات React.
- كل تعديل في البيانات لازم يحافظ على Referential Integrity.
- كل ميزة مهمة يكون ليها Unit Tests.
- كل تدفق أساسي للمستخدم يكون له E2E Test.
- عدم تغيير Storage Schema بدون Migration.
- عدم حذف بيانات المستخدم تلقائيًا عند فشل التحميل أو الترحيل.
- الحفاظ على التوافق بين Web وDesktop.
- Mobile-first في الوظائف التفاعلية.
- Accessibility جزء من Definition of Done.
- كل مرحلة تتنفذ في Branch مستقل مع PR واضح.

---

## Phase 0 — Baseline Audit

الهدف: تثبيت نقطة بداية موثوقة قبل التعديل.

المهام

- [ ] تسجيل الوضع الحالي للـ main branch.
- [ ] مراجعة جميع الـ routes والـ components.
- [ ] حصر جميع عمليات القراءة والكتابة في localStorage.
- [ ] توثيق جميع Domain Entities والعلاقات بينها.
- [ ] مراجعة GitHub Actions ونتائج البناء.
- [ ] تشغيل Unit Tests وTypecheck وLint محليًا.
- [ ] اختبار Web Build.
- [ ] اختبار Tauri Build.
- [ ] إجراء اختبار يدوي للتطبيق على Desktop وMobile.
- [ ] إعداد مجموعة بيانات اختبار واقعية تمثل شركة ناشئة.

المخرجات: Technical Baseline، Domain Model Documentation، Data Flow Documentation، Initial Bug Register.

---

## Phase 1 — Data Integrity and Recovery

الأولوية الأولى.

### 1.1 Storage Recovery

- [ ] منع الكتابة التلقائية للـ default state بعد فشل قراءة البيانات.
- [ ] التفريق بين: No existing data / Valid existing data / Invalid or corrupted data / Unsupported schema version.
- [ ] الاحتفاظ بنسخة من البيانات الأصلية قبل أي محاولة إصلاح.
- [ ] إضافة Recovery Flow يسمح للمستخدم باستعادة النسخة الاحتياطية أو تصدير البيانات التالفة.
- [ ] إضافة رسائل واضحة للمستخدم بدل الرجوع الصامت لبيانات فارغة.
- [ ] التعامل مع Storage Quota Errors.
- [ ] عدم إظهار رسالة نجاح عند فشل الحفظ.

### 1.2 Schema Versioning

إنشاء Storage Envelope يتضمن: Schema Version، Application Version، Export Timestamp، Application Data.
إضافة Migration Layer يسمح بنقل البيانات من الإصدارات القديمة للإصدارات الجديدة بدون فقدانها.

### 1.3 Referential Integrity

إضافة Domain Validation يتحقق من: Uniqueness of IDs، Activity → Lane References، Activity → Role References، Activity → Flow References، Activity → Subtask IDs، 5S Task → Role References، 5S Task → Source Activity References، Self-referencing Flow Links، Duplicate Flow Links.

### 1.4 Centralized Deletion Rules

إنشاء عمليات موحدة لحذف الكيانات: Delete Lane، Delete Activity، Delete Role، Delete Subtask.
كل عملية لازم تنظف جميع العلاقات التابعة لها، بما فيها بيانات 5S، وتقدم للمستخدم تحذيرًا واضحًا لو الحذف هيؤدي لفقد بيانات مرتبطة.

Acceptance Criteria

- لا يتم استبدال بيانات المستخدم تلقائيًا عند فشل القراءة.
- لا توجد Dangling References بعد الحذف.
- يمكن استعادة نسخة احتياطية من بيانات إصدار سابق.
- جميع سيناريوهات الفشل لها اختبارات.

---

## Phase 2 — Domain Model and Core Operations

### 2.1 Activities

تطوير نموذج النشاط: Activity Name، Business Lane، Purpose / Description، Trigger، Inputs، Outputs، Expected Outcome، Execution Steps، Responsible Roles، RACI Assignments، Operational Metrics، Risk Status، Dependencies، Lean Waste Tags.

### 2.2 RACI Management

- [ ] دعم تعيين أكثر من Role للنشاط.
- [ ] التحقق من وجود مسؤول Accountable واضح.
- [ ] منع أو التحذير من تعدد المسؤولين Accountable.
- [ ] توضيح الفرق بين Responsible وAccountable.
- [ ] عرض الأنشطة غير المسندة.
- [ ] عرض توزيع المسؤوليات لكل Role.

### 2.3 Subtasks

- [ ] منع حفظ Subtask بدون عنوان.
- [ ] إضافة Validation للحقول المطلوبة.
- [ ] تحديد Owner Role.
- [ ] إضافة Expected Output.
- [ ] إضافة Notes / Instructions.
- [ ] إضافة Status.
- [ ] إظهار نسبة اكتمال النشاط بناءً على المهام الفرعية.

### 2.4 Operational Metrics

توضيح تعريف كل Metric: Execution Time، Execution Cost، Efficiency، Frequency، Measurement Period.
إضافة إعدادات العملة، مع الحفاظ على EGP كقيمة افتراضية مناسبة للإعداد الحالي.
عدم جمع قيم غير متجانسة أو وحدات مختلفة في تقارير مضللة.

---

## Phase 3 — Operations Flow Map

الهدف: تحويل Flow Map من مجرد رسم إلى أداة حقيقية لفهم العمليات.

### 3.1 Visualization

- [ ] تحسين توزيع Nodes.
- [ ] تحسين عرض أسماء الأنشطة الطويلة.
- [ ] منع تداخل Connections.
- [ ] إظهار نوع العلاقة بين الأنشطة.
- [ ] إظهار الاتجاه بوضوح.
- [ ] إظهار الأنشطة غير المتصلة.
- [ ] دعم العمليات التي تتفرع إلى أكثر من مسار.
- [ ] دعم الروابط التي تعود إلى مراحل سابقة.

### 3.2 Interaction

- [ ] فتح Activity Details بالضغط على Node.
- [ ] Highlight للـ Incoming وOutgoing Connections.
- [ ] إمكانية الانتقال من Node إلى الأنشطة المرتبطة.
- [ ] Zoom In / Zoom Out.
- [ ] Fit to Screen.
- [ ] Pan / Navigation.
- [ ] دعم Touch Interaction.
- [ ] دعم Keyboard Navigation.

### 3.3 Analysis

إضافة تحليلات واضحة: Activities Without Dependencies، Activities With No Incoming Links، Activities With No Outgoing Links، Complex Handoffs، Circular Dependencies، Critical Operational Paths.
لا يتم تصنيف النشاط باعتباره مشكلة لمجرد عدم وجود رابط؛ بعض الأنشطة قد تكون مستقلة بطبيعتها.

---

## Phase 4 — Bottleneck Detection and Operational Analytics

### 4.1 Bottleneck Engine

فصل اكتشاف الاختناقات عن العرض داخل React. إنشاء خدمة مستقلة تستقبل البيانات وترجع: Activity ID، Detection Reason، Severity، Metric Value، Threshold، Suggested Investigation.

### 4.2 Detection Rules

مراجعة القواعد الحالية: Critical Status، Low Efficiency، High Execution Time، Missing Accountable Role.
تحسين مقارنة الزمن بحيث لا تتم مقارنة أنشطة مختلفة في طبيعتها بدون Baseline مناسب.
إضافة إمكانية استخدام: Expected Duration، Historical Baseline، Lane-specific Baseline، User-defined Thresholds.

### 4.3 Reports

- [ ] إصلاح عرض Activity Efficiency بدل Average Efficiency.
- [ ] فصل Manual Risk Status عن Automatically Detected Bottlenecks.
- [ ] عرض سبب اكتشاف كل اختناق.
- [ ] إضافة مقارنة Actual vs Expected.
- [ ] إضافة Operational Risk Summary.
- [ ] تحسين Role Load Analysis.
- [ ] تحسين Waste Frequency Analysis.
- [ ] إضافة Handoff Readiness Score واضح المعايير.
- [ ] إضافة Operational Health Summary.

### 4.4 Handoff Readiness

لا يكفي وجود مسؤول ومهمة فرعية واحدة. يجب تقييم: وجود Accountable Owner، وجود Responsible Owner، اكتمال وصف النشاط، وجود تعليمات تنفيذ، وجود مخرجات متوقعة، توثيق المهام الفرعية، وضوح حالة التنفيذ. يتم توضيح طريقة حساب النتيجة للمستخدم.

---

## Phase 5 — 5S Management

### 5.1 Data Consistency

- [ ] تنظيف مراجع Roles عند حذف Role.
- [ ] معالجة Source Activity عند حذف النشاط المرتبط.
- [ ] منع تكرار المهام عند نقلها.
- [ ] إضافة قواعد واضحة لمزامنة المهام مع الأنشطة.
- [ ] الحفاظ على البيانات عند Migration.

### 5.2 Task Management

- [ ] تحسين Task Editing.
- [ ] إضافة Validation.
- [ ] تحسين Due Date Handling.
- [ ] إظهار Overdue Tasks.
- [ ] إظهار Priority.
- [ ] تحسين Task Ownership.
- [ ] توضيح العلاقة بين 5S Task وActivity Subtask.

### 5.3 Interaction

- [ ] الاحتفاظ بـ Drag & Drop.
- [ ] إضافة بديل باستخدام قائمة Move To.
- [ ] دعم Touch Devices.
- [ ] إضافة Keyboard Support.
- [ ] تحسين Empty States.
- [ ] تحسين Progress Visualization.

### 5.4 Reporting

- [ ] إضافة Overdue Tasks Summary.
- [ ] إضافة Priority Distribution.
- [ ] إضافة Completion Trend.
- [ ] إضافة Section Progress.
- [ ] تحسين Export Report.

---

## Phase 6 — UI/UX and Accessibility

### 6.1 General UX

- [ ] مراجعة Navigation بين Planner و5S وReports وSetup.
- [ ] تقليل ازدحام المعلومات.
- [ ] توحيد تصميم Cards وDialogs وForms.
- [ ] تحسين Empty States.
- [ ] تحسين Confirmation Dialogs.
- [ ] تحسين Feedback Messages.
- [ ] إضافة Undo للعمليات التي يمكن التراجع عنها.
- [ ] توضيح حالة الحفظ والبيانات المحلية.

### 6.2 Mobile Experience

- [ ] مراجعة جميع الشاشات على عرض الهاتف.
- [ ] تحسين عرض Operating Lanes.
- [ ] تحسين Activity Modal.
- [ ] إضافة بدائل للتفاعلات المعتمدة على Hover.
- [ ] تحسين Flow Map.
- [ ] تحسين 5S Task Movement.
- [ ] تحسين الأزرار ومناطق اللمس.

### 6.3 Accessibility

- [ ] Keyboard Navigation.
- [ ] Focus Management.
- [ ] ARIA Labels.
- [ ] Screen Reader Support.
- [ ] Color Contrast.
- [ ] Focus Indicators.
- [ ] Reduced Motion.
- [ ] عدم الاعتماد على اللون وحده لتوضيح الحالات.

### 6.4 Visual Consistency

الحفاظ على الهوية البصرية الحالية، مع توحيد: Typography، Spacing، Colors، Border Radius، Shadows، Iconography، Status Indicators.

---

## Phase 7 — Local-First Architecture and Desktop Reliability

### 7.1 Storage Abstraction

فصل منطق التخزين عن واجهة التطبيق. إنشاء واجهة Storage Service تتعامل مع: Load، Save، Import، Export، Backup، Restore، Migration.

### 7.2 Web Reliability

- [ ] اختبار Reload.
- [ ] اختبار Browser Restart.
- [ ] اختبار Storage Quota.
- [ ] اختبار Import / Export.
- [ ] اختبار ملفات JSON غير الصالحة.
- [ ] اختبار البيانات الكبيرة.
- [ ] اختبار المتصفحات الرئيسية.

### 7.3 Tauri Desktop

- [ ] اختبار Windows / macOS / Linux.
- [ ] اختبار حفظ البيانات بعد إغلاق التطبيق.
- [ ] اختبار Offline Mode.
- [ ] اختبار Import / Export.
- [ ] مراجعة Tauri Permissions.
- [ ] مراجعة CSP بدل تركها "null"، مع التحقق من عدم كسر تشغيل التطبيق.
- [ ] اختبار تحديث التطبيق مع الاحتفاظ بالبيانات.

### 7.4 Backup and Portability

إضافة: Manual Backup، Restore from Backup، Export Full Workspace، Import Workspace، Backup Validation، Schema Compatibility Check. لا يتم إدخال Backend لمجرد تنفيذ هذه الوظائف.

---

## Phase 8 — Quality Engineering

### 8.1 Unit Tests

تغطية: Storage، Migration، Validation، Domain Rules، RACI، Flow Relationships، Bottleneck Engine، Handoff Readiness، 5S، Reports Calculations.

### 8.2 Integration Tests

- Create Lane → Create Activity → Assign Roles.
- Create Activity → Connect Activities → Render Flow Map.
- Delete Lane → Verify All References.
- Delete Role → Verify All Role Assignments.
- Import → Sanitize → Save → Reload.
- Corrupted Storage → Recovery.
- Planner Activity → Create 5S Task → Delete Source Activity.

### 8.3 E2E Tests

إضافة Playwright أو أداة E2E مناسبة. سيناريوهات أساسية: إنشاء Workspace، إضافة Operating Lanes، إضافة Activities، تعيين RACI، إنشاء Subtasks، ربط الأنشطة، مراجعة Reports، إنشاء 5S Tasks، نقل المهام بين المراحل، تصدير واستعادة البيانات.

### 8.4 CI Improvements

الحفاظ على: Typecheck، Lint، Unit Tests، Web Build، Desktop Bundle Build.
إضافة: Integration Tests، E2E Tests، Accessibility Checks، Dependency Audit، Migration Tests.

---

## Phase 9 — Documentation and Open Source Readiness

- [ ] تحديث README بعد اكتمال الميزات.
- [ ] توثيق Domain Model.
- [ ] توثيق Storage Schema.
- [ ] توثيق Migration Strategy.
- [ ] توثيق Bottleneck Rules.
- [ ] توثيق Handoff Readiness Formula.
- [ ] إضافة Screenshots حديثة.
- [ ] إضافة User Guide.
- [ ] إضافة Backup / Restore Guide.
- [ ] مراجعة CONTRIBUTING.
- [ ] مراجعة SECURITY.
- [ ] مراجعة Release Notes.

يجب أن تعكس الوثائق السلوك الفعلي للتطبيق، وليس مجرد الميزات المخطط لها.

---

## Phase 10 — Release Preparation

Release Criteria: لا توجد P0 أو P1 Bugs مفتوحة؛ لا يوجد فقد بيانات في سيناريوهات الاختبار؛ Migration تعمل بنجاح؛ جميع Domain References سليمة؛ تقارير الاختناقات صحيحة؛ Flow Map تعمل على Desktop وMobile؛ 5S تعمل باستخدام Mouse وTouch وKeyboard؛ Web Build ناجح؛ Desktop Builds ناجحة؛ E2E Tests ناجحة؛ Documentation محدثة.

Release Process: Release Candidate → Manual Acceptance Testing → Regression Testing → Version Bump → Changelog Update → Git Tag → Desktop Release → Verify Checksums → Verify Web Deployment → Publish Stable Release.

---

## 3. Recommended Execution Order

| Milestone | Scope | Priority |
|---|---|---|
| M0 | Baseline Audit | Critical |
| M1 | Data Recovery & Integrity | Critical |
| M2 | Domain Model & Core Operations | High |
| M3 | Bottleneck & Reports Accuracy | High |
| M4 | Flow Map Improvements | High |
| M5 | 5S Reliability & UX | High |
| M6 | Mobile UX & Accessibility | Medium |
| M7 | Storage & Desktop Reliability | High |
| M8 | E2E & Quality Engineering | High |
| M9 | Documentation & Stable Release | High |

كل Milestone تتنفذ في Branch منفصل، مع Pull Request واختبارات قبول قبل الدمج.

---

## 4. Definition of Done

أي تطوير جديد يعتبر مكتمل فقط لما: يكون متوافقًا مع Domain Model؛ يحافظ على البيانات والعلاقات؛ يكون له Validation مناسب؛ يكون له Tests؛ يعمل على Web وDesktop؛ يكون قابلًا للاستخدام على Mobile؛ يدعم Accessibility حسب طبيعة التفاعل؛ تكون الوثائق محدثة؛ لا يكسر الميزات الموجودة.

---

## 5. Post-Release Strategy — Startup Operations Intelligence Studio

بعد استقرار المشروع وإصدار Stable Release: يتم إنشاء Fork مستقل لتطوير Startup Operations Intelligence Studio.

Startup Operations الحالي: Value Chain، Operating Activities، RACI، Flow Mapping، 5S، Operational Metrics، Handoff Management.

Startup Operations Intelligence Studio — المشروع المستقبلي: يتم تحديد نطاقه ومعماريته بشكل مستقل، ويمكن أن يتوسع إلى Intelligence وAnalytics وDecision Support وAI-assisted Operations.

شروط إنشاء الـ Fork: اكتمال الوظائف الأساسية للمنتج الحالي؛ استقرار Storage وMigration؛ نجاح اختبارات Web وDesktop؛ توثيق Domain Model؛ توثيق Storage Schema؛ عدم وجود P0/P1 Bugs؛ إصدار Stable Release موثق.

القرار النهائي: نصلح ونثبت Startup Operations كمنتج مستقل أولًا، وبعدها نستخدمه كأساس للـ Fork الجديد، من غير ما نحول الريبو الأصلي إلى منتج مختلف أو نحمّله بميزات خارج نطاقه.

---

## Execution Amendment (Abdullah, 2026-12-16 01:19 EET)

"التنفيذ هيتم ب check list واحدة، وكتابة الكود لحد آخره بال technical requirements بتاعتنا، والتدقيق على كتابة الكود بعد كل مرحلة والاختبارات في الآخر"

Execution via ONE checklist; write all code to completion under our Technical Requirements (§6); code-writing audit after EACH phase/milestone; tests at the END (single final verification). Milestone branches/PRs kept, but milestones are not gated on full test suites — per-phase §6 code audit instead, then one comprehensive test/verification pass at the end (unit/integration/E2E/CI/release criteria) before stable release.
