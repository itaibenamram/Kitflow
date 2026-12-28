# The approval gate

Every Kitflow interview (web or game, kit or story) ends the same way. The interview skills follow these rules; this file is where they are written once.

1. **Look before asking.** Read what the repo already says, and state it instead of asking it ("From the repo: …").
2. **Rounds of at most three questions.** Each question has 2 to 4 options, the recommended one first and marked as recommended, with one line on why.
3. **Write the brief to a file.** An answer that lives only in chat is lost; every later step reads the brief.
4. **Play it back** in a few lines and end with **"Approve, or tell me what to change."**
5. **Gate.** Change the file and play it back again until the user approves. Then write the approval in the brief (`status: approved`), so a session that picks the work up later knows. Nothing is built before approval, and the approval message never brings new questions: every question belongs in a round before the brief.
6. **An approval with a change** in the same message: apply the change, save the brief, then build.
