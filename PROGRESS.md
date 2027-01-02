# Folio build log

## Day 1
- [x] Next.js + Supabase setup, GitHub repo
- [x] Auth: sign up, login, logout (Server Actions)
- [x] Proxy: session refresh and route protection
- [x] Organizations + memberships with RLS
- [x] Create-organization flow (atomic Postgres function)
- Learned: RLS filters rows per user, so security lives in the database

## Day 2
- [x] Clients, client_users and projects tables with RLS
- [x] Shared layout with header and logout (route group)
- [x] Clients list and new-client form
- Learned: change the SQL, regenerate types, then write code
- Moved to Day 3: projects UI
## Day 3
- [x] Projects list and new-project form (client dropdown)
- [x] Milestones table with RLS and composite foreign key
- [x] Project page with milestones (add, mark done, reopen)
- [x] Fixed serif font (broken --font-sans variable) and added a brand color
- Learned: dynamic routes with two params, composite foreign keys for tenant safety
- Moved to later: visual polish (Day 23)
## Day 4
- [x] Invitations table with RLS (staff only), hashed tokens, 7-day expiry
- [x] accept_client_invitation: security definer function that hashes the token itself
- [x] Staff create an invite link from the client page
- [x] Accept page: login redirect with a safe `next`, accept by button press
- [x] Security tests: used link rejected, wrong email rejected
- Learned: store hashes not secrets, check the email as well as the token, avoid open redirects
- Corrected: hash inside the database so a stored hash can't be used as the secret
## Day 6
- [x] Private storage bucket with size and type limits
- [x] Storage policies based on the org id in the file path
- [x] deliverables table with composite foreign key and path check
- [x] Upload form and file list on the staff project page
- Learned: files and records are separate, random storage names, cleanup on failure
- Moved to Day 7: client downloads
## Day 7
- [x] Client rules for reading deliverable records and files (is_client_of_file)
- [x] Download route: checks access, then redirects to a 60-second signed URL
- [x] Download links on the staff page; Files section on the client page
- Learned: signed URLs, two locks (table rule + storage rule), access derived from the recorded file
## Day 8
- [x] Status on every file (pending, approved, changes requested) and a review history table
- [x] review_deliverable: one database function checks every rule and writes the answer
- [x] Client page: Approve or Request changes, with a comment required for changes
- [x] Staff page: status, the client's comment, and a summary line
- [x] Shared status component with different wording for staff and client
- Learned: sensitive writes go through a function, allow-list of safe error messages, the page hides buttons but the database decides       
## Day 9
- [x] comments table with RLS: staff read by org, client reads by project
- [x] post_comment: one function decides the side and records the real author
- [x] Shared chat-style thread (staff indigo, client green, own messages on the right)
- [x] Thread and form on both the agency and client project pages
- Learned: never ask the browser for facts the database knows, and a return address must be built from checked pieces    
## Day 11
- [x] Upload limit lowered to 4 MB to fit Vercel's request limit
- [x] Deployed to Vercel, with Supabase settings as environment variables
- [x] Found and fixed a runtime error from the logs (missing env vars)
- [x] 2FA on the hosting account, live link in the README
- [x] Demo data script (npm run seed): resets, then builds an agency, clients, projects, files, reviews and comments
- Learned: build errors and runtime errors live in different logs; NEXT_PUBLIC_ values are fixed in at build time; a seed should be able to run again safely
- Layer 1 (the core app) is finished and live     
## Day 12
- [x] Resend set up in test mode (no domain), with a reusable sendEmail function that never throws
- [x] Invite email: the invite is saved first, then emailed, and the link stays on screen as a backup
- [x] contact_email on each agency, filled from the creator's login email
- [x] review_notice_details: a narrow database function that hands the review email's details only to the person who answered
- [x] Review email to the agency, sent only after the answer is saved
- [x] Every value a person typed is escaped before it goes into an email
- Learned: email is a side effect that must never break the main job; hand-built HTML needs hand-made escaping; use a function instead of a wide read rule when only a few fields are needed
- Next: live updates                                                                           