# Student Vault Backend

This backend uses Node.js, Express, MongoDB/Mongoose, and MongoDB GridFS for file storage. Supabase is not used.

## Setup

1. Copy `.env.example` to `.env`.
2. Set a MongoDB Atlas or local MongoDB URI and a strong `JWT_SECRET`.
3. Install dependencies: `npm install`
4. Initialize the only admin account: `npm run init-admin`
5. Start the API: `npm run dev`

The API runs on `http://localhost:5000` by default. Configure `FRONTEND_URL` for the frontend origin.
