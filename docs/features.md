# CARE RELAY feature list

Every feature as it exists in the code today, screen by screen. Labels in quotes are the exact English UI text.

## 1. First launch and onboarding

### Splash
- Animated rings with clinic, cross and heart-pulse icons, the Sakhi orb and wordmark.
- Tagline "A little company. A healthier you." and status "Making room for your day…".
- Shows for 1.5 to 3.4 seconds and ends as soon as the app config has loaded.

### Language picker (first run only)
- Heading "Which language feels like home?" with subtitle "Sakhi will listen and reply in it."
- Tiles for 11 languages, each with native name, English name and a check mark: English, हिन्दी, मराठी, বাংলা, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, ગુજરાતી, ਪੰਜਾਬੀ, ଓଡ଼ିଆ.
- "Hear this language" plays Sakhi's greeting in the chosen language.
- "Continue".

### Login
- Phone step:
  - Title "Let's keep this private.", "+91" prefix, 10-digit field.
  - "Send code" is enabled only when 10 digits are entered.
- Code step:
  - "Enter the 6-digit code", six boxes, auto-verifies on the sixth digit.
  - The SMS code auto-fills on Android and on web where supported.
  - "Resend code in {n}s" (30 s), "Change number".
- Error messages: wrong code, too many tries, invalid number, expired code, connection problem.
- Haptic warning on error and success on sign-in.
- Android app: native phone sign-in with Firebase, Play Integrity and automatic SMS retrieval. No browser hand-off.
- The phone number decides the role: patient (default), care coordinator, or ASHA worker.

### Arrival (once per session)
- The name "Sakhi" cycles through all 11 scripts.
- A satellite map of India flies to her location (or saved city) and pins up to 16 nearby gynaecology clinics.
- "Get started →" hands over to Sakhi's voice.

### Voice welcome
- New user: "Hi, I'm Sakhi. What should I call you? Or say you're ready to jump right in."
- Returning user: "Welcome back. Say you're ready, and I'll open chat while we keep talking."
- She can answer by voice or use "Type instead".
- Saying "I'm ready" in any of the 11 languages (for example "मैं तैयार हूँ", "নான் தயாராக இருக்கிறேன்") finishes setup and opens chat.
- Name, age, city, pregnancy and due date are picked up from the conversation and saved to her profile without a card.
- Gender and the private period word are set later in Profile, or by telling Sakhi.

### Hands-free start
- After sign-in, the first tap anywhere starts a voice session, unless she closed voice earlier in the session.

## 2. Home
- Top bar:
  - Wordmark.
  - WhatsApp icon: green tick when linked, clock while linking.
  - Eye icon for discreet mode.
  - Profile icon.
- Discreet chip when on: "Health details hidden · tap to show".
- Greeting "Hello, {first name}."
- "Review what Sakhi prepared · {n} waiting for your OK": opens the pending action cards.
- "You may get ₹X in government support": opens Benefits. Hidden for men and in discreet mode.
- "Talk to Sakhi" card with a large orb: opens full-screen voice.
- "Prefer to type?" card: opens chat.
- Calendar icon "A little ahead of your day", a sheet with three rows:
  - Next visit.
  - Next reminder.
  - Cycle forecast ("Next period in {n} days" or "may be {n} days late"). Hidden for men.
- Home tour (5 steps, spotlight, Skip, Back, Next):
  1. Talk, don't type.
  2. Say "haan" to save.
  3. Your day at a glance.
  4. Everything else.
  5. Hide health details.

## 3. Talking to Sakhi

### Full-screen voice
- Orb reacts to her voice level and animates while Sakhi speaks. Tap to talk or stop.
- Timer, and a status line: "Tap the mic to talk", "Listening", "Thinking" or "Speaking".
- "You" line shows the live transcript. Below it, Sakhi's last reply. When empty, an example suited to the page, such as "Remind me to take my iron tablet at 9 pm".
- The last two action cards appear under the orb.
- Buttons:
  - Mic on/off.
  - Red "End conversation".
  - "Open as chat".
  - "Type instead".
  - Minimise: voice keeps running as a floating bar.
- Error notices with "Retry":
  - Network problem (her message is kept).
  - Could not hear clearly.
  - Did not hear anything.
  - Reply didn't come through.
  - Microphone blocked.
  - Microphone not available.
- Behaviour:
  - Listens again automatically 0.3 s after Sakhi finishes.
  - She can interrupt Sakhi by speaking.
  - Three silent turns in a row close the mic.
  - If a reply is slow, a short filler plays ("Hmm, okay.", "Got it, one second.").
  - Each sentence is spoken as soon as it is ready.
- One remembered opener per session, for example:
  - "How did your visit go?"
  - "Your visit is tomorrow."
  - "Day 3 of your iron tablets."
  - "Your period seems late."
  - "Is that pain any better?"

### Floating "Ask Sakhi" bar (every page except Home)
- Idle: an orb button "Ask Sakhi · Tap and speak".
- Active:
  - Live caption and a 4-bar waveform.
  - Mic toggle.
  - "End".
  - Tap the bar to open full voice.
- Stays alive across pages and docks inside chat.

### Chat
- Header:
  - Back.
  - Switch to voice.
  - "What can Sakhi help with?" feature grid.
  - History.
  - "New chat".
- Feature grid:
  - Shown chips: Cycle (hidden for men), Find a clinic, Find a doctor, Report analysis.
  - Under "More": 3D body map, Understand your body, Care summary, Reminders, Visits, Profile, Care team, Meal plans.
  - "Take a guided tour" spotlights each feature, read aloud if voice is on. She can say "next", "previous" or "end tour".
- Messages:
  - Her bubbles and Sakhi's bubbles.
  - On Sakhi's replies: Copy, Listen, "Explain differently".
  - Inline action cards and document drafts.
  - A typing indicator while Sakhi thinks.
- Empty state, "Try asking":
  - Painful periods.
  - Need a doctor.
  - Iron tablet reminder.
  - Period started.
  - Can't go to hospital because of children.
  - Talk to my coordinator.
- Composer:
  - Camera button for a prescription or report photo. The preview is blurred for privacy. Sakhi reads the photo, replies with a summary and saves it to her documents.
  - Text field "Ask in any language…".
  - Send, or mic when the field is empty.

### What Sakhi does by voice
- Opens any page:
  - Home, visits, reminders, cycle, care team, clinics, profile, chat, care canvas, meal plans, benefits, doctor note, watch data.
  - Also in Romanised Hindi ("kholo", "dikhao") and in native scripts.
- Chains pages: "open reminders then visits".
- Switches language: "talk in Tamil".
- Turns discreet mode on or off.
- Starts and steps through the feature tour.
- Starts a new chat; ends the call on "bye" or "बाय".
- Finds doctors by specialty and city ("find a gynaecologist in Pune") and opens a listing ("open the second clinic").
- Fills a reminder: "remind me to take iron tomorrow at 9 pm". She checks it and taps Save.
- Renames a reminder.
- Cycle tracker by voice:
  - Select a date.
  - Next or previous month.
  - Log or edit a period, pain or flow.
  - Fill a diary entry, then "save this entry".
  - "My period is late" opens the check-in.
- Body map by voice:
  - Open it, pick a region.
  - Move the marker up, down, left or right.
  - Undo, redo, zoom.
  - Saying a symptom ("my lower back hurts") opens the body at that place.
- Meal plans by voice: diet type, plan focus, protein target, servings, pick or swap a meal.
- Documents:
  - "Upload my prescription" opens the photo reader.
  - "Draft a handout as a PDF" creates an editable document with PDF export.
- WhatsApp:
  - "Send it to my WhatsApp" sends the doctor note or the benefits list.
  - "Open WhatsApp".
  - Drafts a message to a clinic for her to review.
- "Which screen am I on?" Sakhi answers.
- Undo: "cancel that", "हटा दो", "wapas le" removes the last saved item.

### Health insights in live voice

"Tell me about anaemia" (or PCOS, infertility, urine infections, breast health, cervical cancer, menopause, bones, mental health, period hygiene) opens an insight panel inside the voice screen:

- Sourced numbers with a bar for each (NFHS-5, WHO, ICMR-NCRP, NMHS, IOF, peer-reviewed meta-analyses). Each source is a link.
- What women ask most. Tapping a question asks Sakhi.
- Warning signs that need a doctor.
- Three next-step buttons (reminder with a set time, meal plan, booking, provider search). Tapping one runs it as a voice request and saves the card.

### At-a-glance panels in live voice

On the voice screen, "show my reminders", "show my visits", "show my cycle", "show my care team", "show my schemes" or "what do I have today?" open a panel inside the call instead of leaving it:

- Reminders: today's timeline (6 AM to midnight) with each reminder time, and taken marks.
- Visits: date tiles with clinic status (calling clinic or confirmed).
- Cycle: ring with the cycle day, next period, fertile days and cycle length.
- Care team: open requests, in progress, referrals and who is working on them.
- Schemes: amount she may receive and matched schemes.
- Today: reminders, visits and cycle together.

Each panel has next-step buttons. "Open it" (or the Open full page button) goes to the full page. "Open my reminders" goes straight to the page.

### Self-care path (home first, doctor when needed)

For pain, cramps, PCOS, thyroid, sleep, stress, tiredness, bloating, back pain, bones, irregular periods or menopause, when she asks what she can do or asks for yoga, Sakhi opens a care path in the voice screen before suggesting a doctor:

1. Remedies: what she can do at home today.
2. Food: what to eat more of and what to cut down.
3. Yoga: a routine of 10 to 60 minutes (30 by default) from 18 poses, starting with breathing and ending in shavasana. Each pose has a drawing, the Sanskrit name, hold time, numbered steps and a caution. Poses unsafe on her period, in pregnancy, with high blood pressure, knee or back injury are left out and listed.
4. Doctor: the signs that mean she should see a doctor, and the specialty.

Buttons set a daily yoga reminder, make a meal plan, or find the best doctor.

### Best clinic match

She describes her worry and asks Sakhi to find the best doctor ("I keep bleeding between my periods, find me the best gynaecologist near me, a woman doctor, book it and send it to my WhatsApp").

1. Sakhi searches nearby clinics for the specialty and reads details (phone, hours, wheelchair access) for the top three.
2. Clinics are scored on rating, number of reviews, distance and what she asked for (woman doctor, near, wheelchair, low cost).
3. The best match opens as a card with a map, the reasons it was chosen and two alternatives.
4. Sakhi requests a visit (the clinic call starts when calling is set up) and sends the name, address, phone and map link to her WhatsApp.

### Graphics Sakhi designs

For a worried question (heavy bleeding, discharge, tiredness, a late period, foods, tests), a second model call decides whether a graphic helps and designs it: a comparison, checklist, steps, bars or key facts, with up to three next steps she can tap. Greetings and commands get none.

### Check-ups for her age

Sakhi asks her age during setup. "What tests should I get at my age?" shows the check-ups that apply (haemoglobin, blood pressure, cervical screening and breast exam from 30, blood sugar, thyroid from 35, bone health from 45), each with a Book button. Advice is fitted to her age.

### One request, many actions (care plan)

A single request such as "book a gynaecologist, remind me to take iron at nine, adjust my meals for iron, draft a message to my doctor and send the plan to my WhatsApp" becomes one `run_plan` action:

1. The concern is saved for the care team.
2. The visit is requested and Sakhi calls the clinic (it stays "Calling clinic" until the clinic confirms).
3. Reminders and notifications are set.
4. The meal goal is updated.
5. A message for the doctor is drafted (copy button).
6. The app renders a one-page plan PDF (steps, statuses, week strip with reminders and the visit day), uploads it to `PUT /v1/me/plans/{id}/pdf`, and the server sends it to her linked WhatsApp.

### Saving rules
- Sakhi only offers first. Nothing is saved until one of these holds:
  - She says yes ("haan", "ji", "ok", "हाँ", "ஆம்" and equivalents in all 11 languages).
  - She asked directly ("note it", "remind me", "book").
  - Sakhi's reply asked no question.
- A short "no" ("nahi", "mat karo", "வேண்டாம்") cancels the pending card.
- One save per reply. Repeats are blocked: the same concern in the same body place with the same symptom is not saved twice.
- If she asks to note a symptom and the AI misses it, the server saves it anyway and says "I've saved that for your care team."
- Sakhi never says "saved" or "booked" unless something was actually saved.

### Safety
Checked before the AI in every turn:
- Self-harm: Tele-MANAS 14416 first, then 112.
- Violence at home: women helpline 181, then 112.
- Heavy bleeding: 108 ambulance and 102 pregnancy transport.
- Fainting or fits: 108 and 112.
- Pregnancy danger signs (bleeding, baby not moving, water breaking): 102 and 108.
When one is detected:
- An emergency card with tap-to-call numbers.
- An urgent task for the coordinator.
- A timeline entry "Emergency help shown".
- The same numbers are not repeated in the next replies.

### Gender
- Men never hear about periods, pregnancy, women's schemes or the cycle tracker.
- Asking for a women-only page gets "That part of the app is for women. I can help with your own health instead."
- Gynaecology, obstetrics and fertility concerns from men are filed as general.
- A man can still ask about a woman in his family. Sakhi answers generally and suggests she talks to Sakhi herself.

### Private word for period
- She can set a word (for example "chumki") in Profile, or tell Sakhi.
- Saying the word alone opens the cycle calendar.
- Sakhi understands it as her period in every language.
- Sakhi always says her word, never "period" or "menstruation", in any language.
- The same word replaces "period" on every screen of the app.
- "Delete my data" clears it.

## 4. Action cards
| Card | Title | Buttons |
|---|---|---|
| Health concern | "Save your health concern" | "Not now", "Yes, save", then "Undo" |
| Visit | "Book this visit" | Same, plus "Other times" chips to change the slot |
| Reminder | "Set this reminder" | Same |
| Period | "Log this period" | Same |
| What is stopping you | "Tell your care team", with options such as video consult, nearer clinic, free 102 transport, Ayushman Bharat, evening slot | Same |
| Coordinator call | "Ask for a call back" | Same |
| Nearer clinic | "Move care closer to home", with consent line | Same |
| Good to know | Bulleted information | None |
| Get help now | "Please call now", with tap-to-call helplines | None |
| Profile saved | "I'll remember this" | None |

- Detail lines include: concern, symptoms, since, specialist, where, distance, when, type, times, flow, pain, due date.
- Compact cards show 3 lines plus "Details".
- Status pills: "Saved", "Cancelled", "Undone".

## 5. Cycle tracker (hidden for men)
- Tabs: "Calendar" and "Patterns". Sub-views: Diary, Check-in, Pregnancy.
- "Cycle stage": Cycle, Perimenopause or Menopause.
- Forecast:
  - "Estimated start · {date}" with a packing tip.
  - "Remind me at 9 AM" sets a reminder for the day before.
- Calendar:
  - Month arrows.
  - Days marked for period, estimated period, diary entry, fertile days, ovulation and today, with a legend.
  - Fertile days show only after 3 regular cycles, and never during pregnancy or menopause.
  - "Do not use these estimates for birth control."
- Selected day: "Log a period" or "Edit period", and "Daily diary".
- Period form:
  - Start date and last day.
  - "Add more details": flow and pain 0 to 10.
- Daily diary:
  - Symptoms (up to 16).
  - Mood: calm, low, anxious, irritable, happy.
  - Flow and pain.
  - Under "Add more details":
    - Energy, sleep, temperature, weight, water.
    - Activity, medicine taken.
    - Cervical observations; ovulation and pregnancy test results.
    - Notes.
- Check-in:
  - Days since the last period and recent symptoms.
  - Mood chart.
  - "Talk about a late period" opens voice.
- Pregnancy view:
  - Weeks and days, trimester, due date.
  - Edit due date, or turn tracking off.
  - Week-by-week guide.
- Patterns:
  - Average cycle length and an irregular-cycle warning.
  - Period length bars, mood donut.
  - Trend chart for pain, sleep, energy, weight, temperature or water.
  - Full history.
- Settings:
  - Cycle guide tour.
  - Show fertility estimates.
  - Start week on Monday.
- Practice data: "add 6 sample periods" or "sample diary 30 days". Kept separate from real history.

## 6. Visits, reminders, care team, clinics
- Visits:
  - "Find a doctor".
  - Each visit card shows video or in-person, date, specialty, facility, "Call" and "Cancel" (with a confirm sheet).
  - Empty: "No visit booked yet. Say "book a doctor"."
- Reminders:
  - "Add a reminder" sheet: title, start date, time in IST.
  - Each reminder can be renamed or stopped.
  - "Ask Sakhi".
- Phone notifications (Android app):
  - One per reminder time, with "Taken" and "Remind me later" (30 minutes) buttons.
  - Discreet mode shows only "You have a reminder".
- Care team:
  - Open and in-progress counts, coordinator names.
  - "I want to talk to my coordinator".
  - Referrals.
  - Updates timeline, for example "Visit booked", "Message from your care coordinator", "Your care coordinator closed this request".
- Clinics:
  - Search by city, locality or "Use my location".
  - Specialty filter.
  - Map pins; filters for rating and price.
  - Listing sheet:
    - Call, WhatsApp, Google Maps, Shortlist.
    - Website, opening hours, wheelchair access, price, reviews.
    - "Save visit questions and remind me tomorrow".

## 7. 3D body (Care canvas)
- A realistic 3D body. Drag to turn it, pinch to zoom.
- Tap the skin to place a marker. The camera flies to the spot and a ring marks it.
- "Body" / "Organs" switch:
  - The body opens on the skin.
  - "Organs" turns the skin to glass and shows 18 organs in their real positions: brain, eyes, windpipe, lungs, heart, liver with gallbladder, pancreas, spleen, small intestine, large intestine, kidneys and ureters, bladder, womb, ovaries, fallopian tubes, breasts, spine, pelvic bone.
  - Men do not see the womb, ovaries, tubes or breasts.
  - Hint "Inside view. Tap any organ to learn what it does."
- Tapping an organ zooms to it, dims the rest and opens its card. The card says what the organ does and when to see a doctor.
- Area chips: Head, Throat and neck, Chest, Upper abdomen, Lower abdomen, Pelvis, Left side, Right side, Upper back, Lower back, Arm, Leg. Plus "Front view" and "Back view".
- Each area lists its organs as chips. For example, chest shows heart, lungs, breast and windpipe.
- Saved symptoms appear as dots coloured from yellow (mild) to dark red (severe).
  - Filter by "Last 7 days", "Last 30 days" or "All".
  - A symptom saved by voice pulses and the camera flies to it.
- Focus card:
  - Organ or area name and its explanation.
  - Past symptoms there.
  - "Ask Sakhi", "Save this spot".
  - Minimise back to the whole body.
- Tools:
  - Zoom in and out.
  - Undo and redo the marker (40 steps).
  - "Saved locations", which can compare two side by side.
  - "Understand your body" lessons.
- Pregnancy week card (when pregnant):
  - Collapsed by default: "Week {n} · You are here".
  - Expanded:
    - Baby's size as a fruit, with cm and g.
    - What is happening for the baby and for her.
    - Check-ups due this week.
    - "Ask Sakhi".
    - "Go to hospital if" danger signs.
  - Arrows step through weeks 4 to 40.
- Lessons, "Understand your body":
  - 11 questions, including what is inside my pelvis, fibroids, PCOS, endometriosis, haemoglobin, placenta, cervix and menopause.
  - Each answer has what to look for, what to do next, a source, "Read aloud" and "Explore in 3D".
  - The 3D models can be drawn on, erased, zoomed and turned.

## 8. Documents, summary, doctor note, benefits, meals, watch
- Report reader:
  - Photo of a report, prescription or bill.
  - Sakhi reads the text and values. She corrects them in a table and links them to a visit, then "Confirm and save to history".
  - Medicines with dose codes become reminders: 1-0-1 means 8 am and 9 pm.
- Compare reports: values from two reports side by side.
- Saved notes:
  - Edit.
  - View the source photo.
  - "Talk about this document".
  - "Add follow-up reminder".
- Visit brief:
  - "What do you want to discuss?" plus checkboxes for reports, body marks, cycle, visits and reminders.
  - Review it, then copy, download or share.
- Personal health brief:
  - Chosen sections, a pain chart and a body image.
  - PDF download.
  - A drafted WhatsApp message to a clinic.
- Doctor note:
  - Written in English from her conversations.
  - Contents:
    - Chief complaint, warning signs.
    - "Where it hurts" 3D body.
    - History, medicines, cycle, reports.
    - Patient's questions, and her own words quoted.
  - "Send to my WhatsApp", "Download PDF", "Write again".
- Benefits:
  - 36 government schemes (11 central, 25 state).
  - "Government support you may get" with a ₹ total.
  - A life-stage path: pregnant, delivery and newborn, food, daughter, every day.
  - Each scheme shows the benefit, conditions, how to apply, documents, helpline and official source.
  - "Answer a few questions with Sakhi" to check more.
  - "Send to my WhatsApp".
- Meal plans:
  - Week strip; diet type (vegetarian, plant-based, with eggs).
  - Focus: everyday, period days, pregnancy, protein.
  - Protein target with progress bar.
  - Breakfast, lunch, snack and dinner options with photos, swipe and "Use this meal".
  - Editable ingredient weights.
  - "Make this plan yours" free-text request.
- Watch data: COROS watch through Android Health Connect. Shows steps, sleep, heart rate, calories, exercise and HRV.

## 9. Profile
- Card with phone, city and age, plus "Edit": name, age, city, gender (Female, Male, Another identity, Prefer not to say).
- WhatsApp: link, open, or disconnect.
- "Personal health brief".
- "Your preferences":
  - "Suggest from my chats" proposes bullets about her.
  - She edits them, one per line, up to 10.
  - "A private word for your cycle" (women only).
- Language: sheet with all 11 languages and "Hear this language".
- "Discreet mode" toggle.
- "Take the tour again".
- Shortcuts to Benefits, Doctor note, Watch data and Saved documents.
- "Delete my health data" permanently removes conversations, reminders, visits, cycle history, body marks, documents and the WhatsApp link.
- "Sign out" (with confirm).
- Footer: "Sakhi does not diagnose or prescribe" and the app version.

## 10. Discreet mode
- Blurs every health detail on screen: calendar, diary, reminder titles, visit specialties, photos, briefs, watch data.
- Home shows "Visit" and "Reminder" without details, and hides the benefits hint.
- Hides coordinator names, body-map history, past symptoms, the pregnancy card and saved documents.
- Phone notifications and WhatsApp replies show counts only.
- Turned on from the Home eye, Profile, or by voice ("discreet mode on").

## 11. WhatsApp
- Linking:
  1. Profile or Home, then WhatsApp, then "Join" (sends the sandbox join message).
  2. "Link my account" opens WhatsApp with a one-time code ("LINK ABCD…", valid 10 minutes).
  3. Sakhi replies "WhatsApp is connected to Sakhi. Send HELP for the available commands."
- The app checks the link status every 3 seconds while linking. A tick appears when done.
- Commands:
  - `HELP` or `TALK`: lists what she can do.
  - `STATUS`: whether WhatsApp is connected.
  - `VISITS`: up to 5 upcoming visits.
  - `REMINDERS`: up to 5 reminders.
  - `SUMMARY`: visit and reminder counts.
  - `BENEFITS`: her scheme list.
  - In discreet mode these show counts only.
- Free text: a full conversation with Sakhi in her language, split into messages of up to 1500 characters.
- Voice note:
  - Sakhi transcribes it and replies in text.
  - She also attaches a spoken reply in Sakhi's voice.
- Photo of a report or prescription: Sakhi reads it, replies with a summary and saves it to her documents in the app.
- From the app: "Send to my WhatsApp" on the doctor note and benefits pages, or by voice ("send it to my WhatsApp").
- An unknown number gets a sign-in link. A known but unlinked number saying "hi" or "help" gets "Open Sakhi, go to Profile and tap Link my account".
- On WhatsApp, Sakhi answers questions only. Saving, booking and changing data happen in the app.
- Security:
  - Every message is signature-checked.
  - Repeated messages are ignored.
  - Rate limits apply.
  - Attachments are limited to 4 MB, JPEG and PNG photos or voice notes.

## 11a. Call Sakhi (phone and in-app calls)

The Call Sakhi assistant receives calls. The outbound booking assistant calls the user's selected demo doctor.

- Doctor Note shares the app's existing PDF as a WhatsApp attachment, with a separate short message.
- The patient can approve one share with the selected doctor for one hour. Share after booking submits the note after slot confirmation. Share only if asked requires a request during the booking call.
- A configured doctor can send `CLINIC READY` to the Sakhi WhatsApp number to open a messaging window and submit any still-approved pending note.
- In app voice or chat, “Send my doctor note to me on WhatsApp” sends the PDF to the patient's linked WhatsApp.

- **In-app call**
  - A phone icon on Home and on the voice screen opens the "Call Sakhi" sheet. It shows the orb, a timer, mute and end.
  - The app asks the backend for a short-lived call token that only works for Sakhi's assistant and the app's own web address. The Vapi server key never leaves the server.
  - The icon is hidden when calling is not configured.
- **Call from your phone**
  - A button in the sheet opens the phone dialer with Sakhi's number already filled in. She can also dial the number directly from any phone.
  - It is a US number, so callers from India pay international rates. A call from an Indian carrier has not been tested.
- **Voice and language**
  - Natural female voice (Naina).
  - Automatic language detection, so she can speak Hindi, English or a mix.
- **What Sakhi can do on a call today (guest mode)**
  - Talk through her concern in plain words.
  - Point her to clinics and doctors.
  - Give emergency numbers (108, 102, 112) straight away on red-flag words.
- **What is built but switched off on live calls**
  - Saving reminders, visits and concerns to her account, after she confirms.
  - It is off until a full signed-in call is tested end to end. Sakhi must only say "saved" after the backend confirms the save.
  - Until then, if she asks to save something, Sakhi tells her to sign in to the app.

## 11b. Clinic booking calls (outbound)

- Confirming an in-person visit on an eligible demo account can call the selected demo doctor. Eligible users can change their default under Profile → Settings → Default doctor. New bookings and retries use the saved choice. Profiles without a saved choice use the configured default. Sakhi introduces herself as a personal assistant and only gives the appointment name if the clinic needs it. When outbound telephony is unconfigured, the visit uses local scheduling.
- The visit stays pending until the clinic confirms it has reserved the slot. The backend records the confirmed date and time, then adds a reminder and a timeline update.
- If the clinic declines or never confirms, the coordinator sees the result and the patient can retry. Each visit allows three call attempts.
- The app shows a written update with the confirmed time. Sakhi can read it aloud during an active Live Voice session, and the patient can replay it under Visits.
- Android can show a local notification when the app fetches a new confirmation and has permission. Tapping it opens Visits. Discreet mode keeps the device notification generic. Patient callback calling is disabled.

## 12. Care coordinator desk
- Tiles: Urgent, Open, Active, Done. Filters: open, in progress, done, all.
- Refreshes every 15 seconds.
- Task list sorted by priority (critical, high, medium, low). Each row shows the patient name, city, kind, time ago, status and assignee.
- Task sources:
  - Emergencies (critical).
  - ASHA home visits.
  - Concerns.
  - Bookings.
  - Callbacks.
  - Barriers.
- Task detail:
  - Patient name, city, language, age, pregnancy.
  - "Call" button.
  - Next visit, cycle status, reminders, last 5 timeline events.
  - Her benefits and latest doctor note.
- Actions:
  - "Start task", "Send note" (typed or dictated), "Resolve".
  - Notes appear on the patient's care-team timeline as "Message from your care coordinator".

## 13. ASHA worker app
- She describes a home visit by voice or text, reviews the transcript, then taps Save.
- Sakhi extracts:
  - Woman's name, village, age.
  - Pregnancy and weeks.
  - Findings.
  - Risk: high, medium or low.
  - A one-line summary.
  - A reply in the ASHA's language.
- High risk includes:
  - Bleeding, fits, severe headache or blurred vision in pregnancy.
  - Swollen face or hands, high blood pressure.
  - Baby not moving.
  - High fever, severe anaemia, breathing trouble.
  - Self-harm, violence.
- The woman's record is reused when the same name and village appear again. Otherwise a new record is created.
- A coordinator task "Home visit: …" is created: high risk becomes critical.
- The woman's timeline shows "Home visit by your ASHA".
- "Recent" list of the last 50 visits with risk colours.

## 14. Updates and Android app
- When a new web version is deployed: "A fresh version is ready · Refresh". It reloads silently if the app is in the background.
- When a new APK exists: "App update available" with "Download" and "Later".
- The Android app loads the live app, so screen changes arrive without reinstalling.
- Android back button: closes the open sheet, then goes back a page, then exits.
- A light haptic tap on every button, with separate patterns for success and warning.

## 15. How it works in real situations

### Knowing who she is (gender)
- Gender is never guessed from voice or name.
- Where it comes from:
  - She chooses it in Profile, under Edit, then Gender: Female, Male, Another identity or Prefer not to say.
  - Or she tells Sakhi ("I am a man", "main ladki hoon"). Sakhi saves it to her profile without showing a card.
- What changes for men:
  - Hidden: cycle tracker, pregnancy card, benefits, the women's organs on the 3D body, and the private-word field.
  - Sakhi refuses women-only actions and gives the reason.
  - Women's specialties are rewritten to general.
- Female, another identity, prefer not to say, and not set: all get the full app.

### Every stage of a woman's life
- Periods: the calendar, forecasts, a daily diary, the patterns view and an irregular-cycle warning.
- Trying to conceive:
  - Fertile days and ovulation, once 3 regular cycles are logged.
  - Ovulation and pregnancy test results in the diary.
  - Trying for more than a year routes to a fertility specialist.
- Pregnant:
  - Week and trimester, plus a week-by-week guide on the cycle page and on the 3D body.
  - Check-ups due each week.
  - Danger signs, which trigger an emergency card with 102 and 108.
  - Schemes: PMMVY, JSY, JSSK and state schemes.
  - A pregnancy meal plan.
  - Fertile-day estimates are switched off.
- Perimenopause and menopause:
  - A cycle stage setting that stops forecasts.
  - The diary tracks bleeding, sleep and symptoms.
  - A perimenopause info card and lesson.
- Conditions:
  - PCOS, thyroid and hair growth route to endocrinology.
  - Endometriosis and fibroids route to gynaecology.
  - Anaemia and diet route to nutrition.
  - Low mood routes to mental health.
  - Each has a lesson with a 3D model.
- Shared phone or privacy needs: discreet mode and the private period word.

### Late or unusual cycles
- She can raise a late period in three ways:
  - Saying "my period is late" (also "मेरा पीरियड देर से है", or her private word) opens the health check-in.
  - The check-in shows days since her last period and recent symptoms, and has "Talk about a late period".
  - Home's day-ahead sheet shows "Your period may be {n} days late".
- Sakhi brings it up herself: when a period is more than 2 days late, the next session opens by asking about it.
- Sakhi offers to save it as a concern for the care team, and suggests a pregnancy test or a doctor visit.
- Irregular cycles:
  - "Your cycle looks irregular. It is worth talking to a doctor." in Patterns.
  - Fertility estimates hidden.
- Heavy bleeding, or bleeding in pregnancy: emergency card at once.
- Pain: logged per period (0 to 10) and per diary day.
  - A pain trend chart in Patterns.
  - "Recorded period pain" chart in the health brief.

### Finding clinics and doctors, then contacting them
1. Ask Sakhi ("find a gynaecologist near me", "find doctors in Pune"), or open Clinics or Find a doctor.
2. Search by city, by locality, or with "Use my location".
3. Pick a specialty: gynaecologist, pregnancy care, hormone specialist, fertility, counsellor, dietitian or general physician.
4. Results appear on a map and in a list. Filter by minimum rating (3+, 4+, 4.5+) and price level.
5. Open a listing (by tap or by voice, "open the second clinic") to see:
   - Address, phone and website.
   - Opening hours, wheelchair access and price level.
   - Recent Google reviews.
6. Act on it:
   - "Call".
   - "Open in Google Maps" for directions.
   - "Shortlist".
   - "Save visit questions and remind me tomorrow".
7. "WhatsApp":
   - Sakhi drafts a message to the clinic ("Hello {doctor}, I would like to arrange a consultation…").
   - She edits it, then it opens in WhatsApp with the clinic's number.
   - She can also say "WhatsApp the clinic saying …".
8. Personal health brief for the clinic:
   - She ticks what to share (concerns, pain chart, body map image, reports, cycle) and a consent line.
   - "Download PDF", then attaches it in the same WhatsApp chat.
9. Doctor note: a separate English clinical summary she can send to her own WhatsApp or show at the clinic.

### Sakhi remembers and follows up on her own
- At the start of each session Sakhi opens with one remembered item, for example:
  - "How did your visit go?" (visit in the last 3 days)
  - "Your visit is tomorrow." (visit in the next 2 days)
  - "This is day 3 of your iron tablets. Have you taken today's?"
  - "Your period seems late."
  - "Is that pain any better?" (open concern 2 or more days old)
- Every reply knows her saved concerns, body marks, reports, visits, reminders and cycle, so Sakhi never asks the same thing twice and never re-offers something already saved.
- Coordinator replies show on her Care team timeline.

### Notifications
- Android app: a phone notification at every reminder time (medicine, follow-up, packing for her period).
  - Buttons "Taken" (recorded on the server) and "Remind me later" (30 minutes).
  - Discreet mode shows only "You have a reminder".
- Reminders come from:
  - Voice.
  - The Reminders page.
  - Prescription photos (each medicine with its dose times).
  - Report follow-ups.
  - The period forecast ("Remind me at 9 AM").
  - Clinic visit questions.
- The care team is told in the app timeline. Emergencies reach the coordinator desk as critical tasks.
- Not built yet: server push and WhatsApp reminders.

### Fully voice-controlled and agentic
- Every page, form and tool can be driven by voice.
- Several steps can go in one sentence ("open reminders then visits").
- She can say "save this entry", "undo", or "which screen am I on?".
- Sakhi acts and then asks for her OK. Saves need a yes or a direct request.
- Every change can be undone ("cancel that").
- Reads photos of prescriptions and reports, creates reminders from them, drafts documents and PDFs, and sends things to WhatsApp.

### Any language
- 11 languages for listening, speaking and every screen: English, Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi and Odia.
- Switch any time: Profile, then Language, or say "talk in Tamil".
- Hindi replies always use Devanagari, even if she types in Roman letters.
- Sakhi speaks of herself in the feminine in Hindi and Marathi.
- Commands and yes/no words work in every script, plus Romanised Hindi.

### Personalising Sakhi from Profile
- "Your preferences":
  - "Suggest from my chats" proposes up to 10 facts about her (for example "Prefers evening appointments", "Vegetarian", "Works night shifts").
  - She edits and saves them, one per line.
  - Sakhi uses them in every conversation and in her health brief.
- "A private word for your cycle" (women).
- Name, age, city and gender.
- Language.
- Discreet mode.
- Meal plan diet type and protein target.
- "Delete my health data" wipes everything, including preferences and the private word.
