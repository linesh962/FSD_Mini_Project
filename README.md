# CareerAI (run without Docker)

You need only **Node.js 20 or newer** (download the LTS version from nodejs.org).

## 1. Install (once)
Open a terminal in the `careerai_v4` folder and run:

    npm run setup

This installs everything for the backend and frontend. It takes a few minutes.

## 2. Start the app
    npm start

Wait until the terminal shows `API running on http://localhost:5000` and the frontend shows `Local: http://localhost:5173`.

Open **http://localhost:5173** in your browser.

To stop the app, press `Ctrl + C` in the terminal.

## Optional settings
To enable Gemini AI, Google sign-in, or the admin page, create a settings file:

    copy server\.env.example server\.env

Then open `server\.env` in a text editor and fill in the values. Restart with `npm start`.

- **MONGO_URI:** leave empty to use the built-in database. Data resets each time you stop the app. Paste a MongoDB Atlas connection string to keep data.
- **GEMINI_API_KEY:** enables full AI mentor answers and AI-graded interviews.
- **GOOGLE_CLIENT_ID:** enables Google sign-in. For the frontend, also create `client\.env` containing `VITE_GOOGLE_CLIENT_ID=your-id`. Add `http://localhost:5173` as an authorized JavaScript origin in Google Cloud.
- **ADMIN_EMAILS:** your email, so the `/admin` page works.

## Other features
- Resume upload (PDF or DOCX) on the onboarding page
- Job matches, mock interviews, and the admin panel
- Tests: `npm run test --prefix server`

## Troubleshooting
- **"port already in use":** another program is using port 5000 or 5173. Close it and run `npm start` again.
- **First start is slow:** the built-in database downloads once (about 100 MB), so it needs internet access that first time.
- **Errors after an update:** delete the `node_modules` folders, then run `npm run setup` again.
