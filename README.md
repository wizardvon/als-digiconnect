# ALS DigiConnect

ALS DigiConnect is a mobile-first Progressive Web App for the **Workshop on the Digitization of Alternative Learning System (ALS) Learning Resources for ALS Learning Management System**.

Participants join with a simple profile, answer live questions, and responses appear instantly on the presenter dashboard through Firebase Firestore `onSnapshot` real-time listeners.
The presenter dashboard also includes a participant roster with names, sub-offices, roles, and live scores.

Resource Speaker: **Michael Bon L. Jaime**

## Files

- `index.html` - single-page app shell
- `style.css` - dark responsive interface
- `app.js` - routing, Firestore logic, participant flow, presenter dashboard
- `manifest.json` - PWA manifest
- `service-worker.js` - offline cache for core files

## Firebase Setup

1. Create a Firebase project at <https://console.firebase.google.com/>.
2. Add a Web App in Project Settings.
3. Copy the Firebase config object.
4. Open `app.js` and replace the placeholder `firebaseConfig` values.
5. In Firebase, open Firestore Database and create a database.
6. Copy the contents of `firestore.rules` into Firestore Rules, then publish.

The included `firestore.rules` file is designed for a controlled workshop demo. It allows participants to join, submit responses, and listen to live updates.

Use stricter rules before public long-term deployment.

## Firestore Collection Structure

```text
sessions
  activeSession
    currentQuestion
      id
      text
      type
      options
      status
      createdAt

participants
  participantId
    fullName
    subOffice
    role
    score
    scoreUpdatedAt
    joinedAt

responses
  responseId
    questionId
    questionText
    participantId
    fullName
    subOffice
    role
    answer
    createdAt

archivedQuestions
  questionId
    question data
    archivedAt
```

## Presenter Passcode

The default presenter passcode is:

```text
ALS2026
```

To change it, open `app.js` and update:

```js
const PRESENTER_PASSCODE = "ALS2026";
```

## Deployment

### GitHub Pages

1. Push these files to a GitHub repository.
2. Open repository Settings.
3. Go to Pages.
4. Select the branch and root folder.
5. Save and wait for the Pages URL.

### Firebase Hosting

Install Firebase CLI:

```bash
npm install -g firebase-tools
```

Login and initialize hosting:

```bash
firebase login
firebase init hosting
```

When asked for the public directory, use:

```text
.
```

Deploy:

```bash
firebase deploy
```

## Workshop Use

1. Open the app URL on the projector.
2. Go to **Presenter Dashboard**.
3. Enter the passcode.
4. Launch a question from the question bank or create your own.
5. Share the URL or QR code with participants.
6. Participants tap **Join as Participant**, enter their profile, and submit answers.
7. Watch live responses, counts, ratings, and short-answer themes update instantly.
8. Use the response scoring buttons to award or deduct points while the roster leaderboard updates live.
