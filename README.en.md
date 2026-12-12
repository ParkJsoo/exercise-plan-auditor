# Exercise Plan Studio

[한국어](README.md)

A local tool for exercise professionals to compose draft plans from confirmed member conditions, import and edit existing plans, compare alternatives, review changes, and finalize member-facing plans. The current interface is in Korean.

It provides adult fitness, body composition, strength, and hypertrophy drafts, plus composition within a professional-supplied rehabilitation envelope. Drafts use local exercise cards and composition rules, not generative AI prescriptions. Checks cover explicit conditions, calculations, and execution details; they do not certify recommendation quality, individual suitability, or clinical safety.

## Run

Requires Python 3.12+ and Node.js 22.12+.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
npm --prefix frontend ci
```

Start the API and web app in two terminals, then open the [plan workspace](http://127.0.0.1:5174).

```sh
.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

```sh
npm --prefix frontend run dev
```

[API documentation](http://127.0.0.1:8002/docs) is available locally. After installing dependencies, general planning needs no internet connection or API key. Automatic body composition reading requires Swift, Vision, and PDFKit on macOS; manual entry remains available elsewhere.

## Compose a plan

Choose available weekdays to favor evenly spaced sessions in each seven-day period from the plan start. Check availability if it cannot accommodate a preferred or prescribed frequency. Open **주차별 구성 비교** to compare dates, volume and gaps between weeks and jump to a session. Calendar gaps alone cannot establish recovery.

When shortening a session, preserve resistance sets or aerobic time, or compare feasible approaches. If neither can be preserved and you did not require one, both may be reduced. Compare doses, rest counts and session and plan-week totals before applying and reviewing. Editing the plan ends the option to undo the previous alternative. If shortening or moving a week fails, check for a conflict between retained aerobic minutes and the target, the first date range, or unavailable weekdays before retrying.

When importing a plan, check frequency and caution notes separately from exercise volume. A single rest duration is converted to seconds. Check the source and complete any blank fields for ranges or mixed durations.

Week moves show changes to the calendar gaps on either side. Review timing and recovery when adjacent sessions on the same or successive dates share movements or purposes.

1. Choose **Create from a case** or **Review an existing plan**.
2. Enter actual age, goal, experience/activity, time, frequency, equipment, and health/restriction information. Distinguish confirmed, unknown, not applicable, and conflicting information, with sources and confirmation dates. Selecting a case does not populate member facts. If you have verified the absence of exercise restrictions, select **운동 제한 없음 확인** and record the source and date. Reconcile any remaining restriction text with that status.
3. Choose a start date and 1–8-week duration, then compose a draft or add sessions manually. Existing text supports a bounded notation reader: `YYYY-MM-DD` date headings and one exercise per line, with Korean set, repetition, minute, and rest-second notation. Missing values, ranges, and compound units require manual correction. This is not unrestricted natural-language understanding.
4. Edit dates, exercises, doses, intensity/scales, rest, load-selection procedures, execution instructions, and adjustment conditions. Day, calendar week, month, and period views share one plan. Frequency limits and weekly alternatives use seven-day intervals from the start date.
5. Select a criterion and provide a reason and goal to preserve for exercise, session, or weekly alternatives. Specify equipment for an exercise replacement, or set a target and optional minimum aerobic time when shortening a session. To use more of the available time in a general session, choose the option to extend existing aerobic activity and enter a target duration and maximum added aerobic minutes. The selected session must contain a single standard aerobic exercise, either walking or stationary cycling. The comparison respects the session cap and any confirmed aerobic cap. Rehabilitation, exercise restrictions, imported source text, and custom exercise or progression instructions require manual review and editing. For a weekly change, enter the new first workout date within the same seven-day interval. Other free-form requests require manual editing. Applying or undoing an alternative creates a new revision and reruns checks.
6. Review the current plan and resolve conflicts, required missing information, and unsupported conditions. Exercise findings show the date, session, and fields to check. Select a field button to jump to its input. After reviewing execution details, enter the reviewer and finalize the member plan. Select a version and choose **PDF 파일 받기 (Download PDF)** for an A4 plan. Find workout days on the calendar and use the session index to locate each page. Session tables show order, dose, intensity, rest, equipment and instructions. Shared load and adjustment notes identify the exercises they apply to. **인쇄 (Print)** opens the print dialog with the same PDF in supported browsers. On iPhone or iPad, choose **Download PDF** or **Print**, then tap **Open PDF in a new tab** when it appears. Use **Save to Files** or **Print** from the share menu. You can change the file name in the save dialog. Select A4 paper.

For general drafts, select the actual machines available from leg press, chest press, seated row, and hip thrust. Selected machines inform draft exercises and substitutions for the corresponding movement purpose. **Machine (type unknown)** leaves the specific equipment unselected.

Choose **Start managing equipment by location** to move existing items and settings to the default location. Name each training location and register multiple configurations for the same equipment. For loaned items, record receipt and the first and last usable dates, inclusive. Leave unknown counts blank. Once a location’s list is marked complete, missing items are considered unavailable.

- Search by Korean or English name, select the item and register it. Mini and full-size stability balls are separate items, as are yoga rings and Pilates rings. When availability is unknown, confirm direct access or the loan status. Record wrist and ankle weights separately in kg per item.
- Assign a location to each weekly session before generating a draft, then adjust individual sessions in the editor. For imported plans, select the actual configuration. Recheck changed or removed assignments. Register a wall for wall push-ups. For dumbbells and kettlebells, confirm the weight per item and the available and required counts.
- Use **Add exercise** or the visit’s **Exercise card to compare** to select a two-handed kettlebell deadlift, kettlebell goblet squat, flat-band pull-apart, foot-anchored tubing curl, chair-supported double-leg heel raise, two-bottle curl, or seated band chest press. These seven movements are available for manual selection in general plans and visits. Automatic drafts and rehabilitation protocols exclude them.
- Register two equally weighted bottles together and enter the measured weight of one in kg. Register flat bands and tubing separately. A seated press also needs a chair at the same location. Verify each movement’s setup. In a plan, enter total minutes including the transition into that movement, setup, exercise and rest. After applying an alternative, recheck its conditions and dose.
- Select **seated knee extension** (no added weight), **mini-loop lateral walk**, **bench-supported single-arm dumbbell row**, or **front-facing wall arm raise** manually in general plans and visits. Choose one side or a sequence and enter each side’s sets, repetitions and hold per repetition. Count one lateral step when the trailing foot follows the leading foot. Select the dumbbell for each working arm and a bench at the same location. You can reuse one dumbbell sequentially. The wall raise also supports both arms together.
- Sets and times add across sequential sides. Both arms together count once. Enter movement seconds excluding the hold, rest between sets on the same side, total setup and transition time including side changes, and any additional assistance time. Enter zero when no time is needed. Confirm imported combined counts manually. These four movements are excluded from automatic drafts, exercise substitutions and rehabilitation protocols.
- Manually select these movements in a general plan or single visit. Chest stretches on a foam roller and supported mini ball curl-ups require a mat and the roller length or ball diameter in cm. For the Pilates ring reach, record the leg extending backward. For a seated yoga ring stretch, register a chair and record the arm bent behind the head. Enter a hold per repetition for both stretches. Check location, position, range and loan dates. All four movements are excluded from automatic generation, substitution and rehabilitation orders.
- For a general plan or visit, manually choose a block-supported easy seated pose or a supine hamstring stretch with a yoga strap. Register a mat at the same location. Record the block height in cm with its widest face down. For a non-elastic strap, enter its full length in cm and your grip position separately, then identify the leg to raise. Enter the hold per repetition for both movements.
- For the slider lateral lunge, record the contact surface and flooring and select the sliding foot. Enter kg per cuff for seated exercises. Add each ankle separately for weighted knee extensions. For shoulder shrugs, use two matching wrist weights and count both shoulders together. If an imported knee extension mentions a weight ambiguously, check the source before selecting the variant. These movements are for manual selection in general plans and visits only.
- Manually select a single-hand gripper squeeze or a five-finger spread in general plans and visits. Add a separate entry per hand. Record the starting handle gap and actual resistance setting for a two-handle gripper. For a band with a separate loop for each finger including the thumb, enter its size and resistance grade. Palm-squeeze rings are excluded. Recheck the range, dose and setup when changing hands or devices.
- Select a two-foot balance pad stance or an out-and-back cone walk manually in general plans and visits. Both require an instructor present every time. Enter the pad width, depth and thickness in cm. Confirm the person can stand with eyes open and both hands on a fixed rail at the same location. Register two cones. Record their center spacing and the available length including turning space at both ends in meters. One round trip ends back at the start facing the original direction. Include turns in the round-trip time and record the pause after each trip separately. This is a direction-change drill and does not count toward aerobic minutes or a walking test result.
- In general plans and visits, manually select a **two-handed overhead floor slam** or a **two-foot jump and stick**. Enable location-based equipment management. Verify a dedicated area for one participant and an instructor present each time. Register one no-bounce ball rated for floor slams and its weight in kg. A regular medicine ball cannot substitute. For bodyweight jumps, enter the landing area and range without registering a tool. Record time to reset after retrieval or stabilize after landing for every repetition, separately from rest between sets. Wall and partner throws, box jumps and continuous rebound jumps are unsupported.
- Select the standing two-handed suspension low row or chest press manually in a general plan or consultation. Register the trainer model and dedicated anchor separately at the same indoor facility. Check the attachment method, facility inspection record and supervision for each session. Record strap marks, foot position, body lean and range of motion. A measured angle from vertical is optional. Recheck conditions after setup changes. Member handouts omit the inspection record. Door anchors, suspended feet, automatic recommendations and rehabilitation plans are outside this feature’s scope.
- For supported two-foot standing, register a BOSU Pro dome side up and a fixed rail at the same site. Select the activity manually in a general plan or consultation. Confirm supervision, two-hand support, foot spacing, time to mount and dismount, and hold time. Platform standing, jumping and pad substitutions are excluded.
- For supervised forward water walking, register an indoor lane of uniform depth with a continuous fixed rail. Compare actual depth with the individually authorized range in cm. Check one-way distance, stop and return, entry and exit assistance and time, supervision and emergency response.
- Add a group circuit to a session to schedule its exercises for each team. Check start times in seconds, occupancy, transfers, zone capacity and concurrent supervision. Each zone admits one team at a time. This staff schedule stays separate from individual exercise doses and member handouts.
- For an accompanied straight walk on a flat indoor route, record the identifier, handle height and hand for one professionally fitted single-point stick. Select it manually in a general plan or consultation and document support, walking method, companion duties and rest points. This is separate from unaided cone walking and excludes group sharing and rehabilitation clearance.
- Use the optional TUG section in member information or consultation measurements to record actual test conditions and stopwatch readings. Interrupted or incomplete tests retain a reason without a time. Saving the workspace or visit also stores unfinished tests and earlier versions of corrected records in this browser. Tests stay out of member handouts and exercise volume calculations and do not assign fall risk or clearance. Separate test entries before importing a workout.
- When several configurations qualify, designate one for general drafts. You can link one additional item or support alongside the primary equipment. Adding names does not expand the automatic exercise library. Rehabilitation dumbbells must match the authorized weight per item and count. Extra equipment outside the rehabilitation protocol is unsupported.
- For single visits, check the activity location and the equipment needed for the fallback separately. For loans, confirm the activity date and the last date for repeated actions. Location names and selected configurations appear on handouts. Keep identifying data and private notes out of those fields.

For simple single-location entry, you can still record one setup per tool using the original equipment selector. Enter the resistance and anchor for a band row, height (cm) and support for a step-up, ball mass (kg) for a medicine ball squat, or total weight including the bar (kg) for a barbell Romanian deadlift. To prioritize the step, ball, or barbell when the corresponding movement is scheduled, select the movement under **Observed movements and starting dose** and confirm the member information and environment. After a general-plan substitution involving any of these tools, including a band, enter sets, repetitions, and rest again.

With a rehabilitation protocol, check the member's total aerobic time limit per session and resistance set limit per exercise under **회원에게 확인한 분량 상한**. Reconcile conflicts with required orders at their sources. Initial generation does not reduce a prescribed dose to fit. A requested shortening must respect both explicit adjustment ranges and member limits.

For rehabilitation, separately record the authorized setup, load, instructions and stop conditions in the professional’s protocol. The setup must match the member’s environment. Step-ups are separate from squats. Changing equipment settings during a single visit requires a new observation and agreement for that action. The settings appear on the handout for the relevant exercise.

General drafts can use a preferred frequency and a shorter time budget within availability. Confirming an aerobic movement and its starting duration also includes that dose in strength and hypertrophy drafts. Body composition drafts put a confirmed aerobic activity after the warm-up. Fitness drafts put it after resistance work. Without a confirmed aerobic activity, the two goals share the same default layout. Revisit the constraints if the dose cannot fit. Open **회차 구성과 입력 대조** in the editor to compare current session values with these inputs after edits.

For a general draft, optionally record **Observed movements and starting dose**. Once the source and date under member information are confirmed, the draft prioritizes familiar resistance movements for the same purpose when equipment is available and uses documented aerobic choices and dose limits. Rehabilitation plans follow the confirmed rehabilitation instructions.

Enable **확인한 저항운동만 사용** (observed resistance movements only) to rotate up to three distinct movement purposes per session in a general plan, using one observed exercise per purpose with available equipment at that location. Generation stops and identifies the session if none are available. The list also limits replacements and applies to manual and imported plan reviews. Reconfirm member information after changing the list.

Changing member information, confirmed measurements, or the plan invalidates earlier reviews for finalization. Earlier finalized snapshots retain their original information and plans. Session duration estimates include three seconds per repetition, between-set rest, and 30 seconds between exercises; actual duration may differ. Unknown doses are not displayed as zero.

## Rehabilitation and optional measurements

Rehabilitation composition requires a professional-confirmed protocol source/version, current stage, function and concurrent procedures, allowed exercises with exact doses, rest, intensity and execution conditions, weekly session cap, and reassessment conditions. Availability and rehabilitation-authorized frequency are separate. General goals can be combined with a rehabilitation envelope; changing the goal keeps the entered restrictions active. The product does not validate protocols or automatically determine stages, progression, or exercise clearance. It does not prescribe from diagnosis names or elapsed postoperative time alone.

### Building a period plan from rehabilitation instructions

1. Open **재활 허용 범위 입력** in the member form. Mark each order as required once per session, optional (add manually at most once), or one of an explicit choice group. Give the same group name only to movements the professional permits as substitutes with the same purpose and side. Use exactly one per group in each session. For optional orders only, start a manual plan.
2. Band shoulder internal and external rotation with the arm at the side, forward towel table slides, standing stick-assisted shoulder flexion, seated unweighted toe towel scrunches and whole-hand therapy putty squeezes require location inventory and **지시한 주당 구성 횟수**. Schedule that number on distinct days in each seven-day period from the start date. Record one side per row. For stick assistance, select the receiving arm. Verify movement, hold per repetition, rest between sets, transitions and additional assistance in seconds. Leave unknowns unresolved.
3. Compare changed instructions with the last final edition of the same plan in review. Changes clear the undo option for an applied alternative and require a new source check for imported plans. Older imported rehabilitation drafts without a record of this comparison also need a new check. Verify the complete protocol before confirming it. Earlier drafts without order roles need renewed confirmation. Prior final editions remain available. For imports, compare the source with **대조할 허용 지시** before editing. Reading the text does not link or authorize an order. Recheck the source and review again after changes.
4. The app cannot infer clinical meaning, per-session exceptions or changes of rehabilitation stage. Member documents include protocol, stage, restrictions, progression conditions, source, verifier and exercise settings. Keep internal notes and personal contact details out of those fields.

### Optional body composition data

InBody/body composition input is optional. Compare PNG, JPEG, or single-page PDF candidates with the original, correct them manually, and use only confirmed values. See [supported formats, local processing, and limitations](public-docs/en/body-input.md). Measurements do not determine strength, pain causes, rehabilitation stages, or exercise clearance.

## Small screens and device scope

Narrow screens provide member, plan, and review panels for authoring and finalization. Panel changes and viewport rotation preserve current input and the selected plan view. Review findings link to the affected session. Body composition originals support zoom and switching back to entered values. Confirmed device and measurement conditions appear in finalized plans.

Software workflows for both entry paths were checked at 360/390/768/1024px viewport widths. This does not replace actual iOS/Android keyboard, camera, app-lock/resume, or print/PDF delivery testing. Automatic report reading is a local macOS path; mobile OCR is unsupported. The app does not expose the server or automatically connect devices.

## Storage and recovery

Work is held only in browser memory by default. **Save work on this device** stores the current draft, confirmed member information, confirmed body measurements, and earlier finalized snapshots in that browser's site data. Original reports and previews are excluded. Saving is manual; save again after edits. Unconfirmed body entries remain in memory and are excluded from saves. Failed saves preserve the current on-screen input. Automatic synchronization and editable-workspace transfer between devices or browsers are unsupported. **Load saved work** replaces the current draft with the saved copy and clears its active review. Earlier finalized snapshots are retained.

Do not enter or save real health information on shared devices. Local storage does not replace an authenticated, encrypted record service. Remove saved work by clearing this site's browser data. Without saving, print/save finalized plans as PDF before refreshing or closing. Local non-retention and external provider policies are separate; the current optional report reader sends no data to external AI services.

## Legacy aerobic checker and local AI

The [legacy checker](http://127.0.0.1:5174/?legacy=1) remains available separately. It checks time, rest, equipment, intensity notation, and explicit restrictions for a single adult aerobic session repeated weekly. It is separate from the new multi-session planning and finalization flow.

To use Ollama with a local model already installed, run the following. This command does not buy or download a model.

```sh
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 AUDITOR_OLLAMA_MODEL=YOUR_LOCAL_MODEL \
  .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 5184
```

Use **Check my plan** at `http://127.0.0.1:5184/?legacy=1`. The limit is 3,500 characters for plans and 1,500 for conditions; the app does not save these inputs to files. Set `AUDITOR_OLLAMA_PORT` if Ollama uses a port other than 11434. Without a model, only example replay is available. Failures and withheld results remain explicit; legacy parser verification does not establish new-plan recommendation quality.

The existing evaluation runner remains available.

```sh
.venv/bin/python -m evals.llm_audit --corpus /path/to/corpus --split development --model YOUR_LOCAL_MODEL
```

Options include `--split validation`, `--case-id`, and `--port`. Default run artifacts are stored in `artifacts/llm-parser/`. Do not put real member information in public test data or ordinary logs.

## Validation and current limitations

```sh
.venv/bin/python -m pytest
npm --prefix frontend run build
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:e2e
```

Browser tests start separate servers on API port 8014 and web port 5204. Override them with `STUDIO_TEST_API_PORT` and `STUDIO_TEST_WEB_PORT`. Set `AUDITOR_CHROME_PATH` to an installed Chrome executable to skip downloading Chromium.

Software regression checks cover state/calendar consistency and synthetic tasks. Real professional workflows, recommendation quality, clinical outcomes, and actual body composition report accuracy require separate validation. Automatic recommendations for minors and rehabilitation-stage recommendations are unsupported. Narrative health restrictions are not automatically interpreted or cleared; professionals must adjust general drafts using confirmed load-selection procedures and observed responses.

## Single-visit consultation and action guide

You can enter an aerobic limit per session under activity and experience. Keep each action’s duration including breaks within the limit and check its instructions. If several actions share one session, check their combined time yourself.

Choose **1회 상담·실천 안내** on the start screen. No plan duration or member account is required. Record the reason for the visit and today's question, then confirm relevant information. Body composition data is optional; select only confirmed measurements relevant to the discussion. Discuss and select, edit, or hold individual actions with a reason. A concrete exercise requires confirmation of adult scope, activity and restrictions, dose, intensity, rest, and observed execution. When rehabilitation restrictions apply, the consultation can document questions for follow-up but cannot approve a specific exercise.

Record the key points, follow-up questions, actual conversation, and professional before reviewing. Zero selected actions can yield an **explanation and follow-up guide**. An institutional handoff is recorded separately from ordinary guide delivery. Edit the current draft and review again to issue a revised guide; earlier versions remain available. Use **PDF 파일 받기 (Download PDF)** to get the selected visitor guide without a print dialog. Practice guides highlight when, where and how to start. With no agreed action, the guide leads with what to check. Long instructions continue in an appendix. **Print** uses the same PDF. On iPhone or iPad, save or print from the PDF share menu in the new tab. If the dialog does not appear, choose **새 탭에서 PDF 열기 (Open PDF in new tab)**. Browsers without a PDF viewer require downloading the file to print. Downloading or printing does not mark a guide as delivered. Record the actual delivery method and reviewer separately.

**이 상담 저장** saves each visit separately in the current browser. Starting the next visitor shows unsaved changes and undelivered guides before opening a blank visit. Original body composition reports and unconfirmed body composition entries are excluded. Explicitly saved visits can be reopened by their storage number. Period-plan records remain separate. There is no automatic conversion to a long-term plan or synchronization between devices.
