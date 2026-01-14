# 📝 Real-time Collaboration Platform

A full-stack **real-time collaborative document editing platform("CollabDocs")** where multiple users can create, share, and edit documents together with live updates — similar to Google Docs (basic version).

---

##  Features

-  User Authentication (Register & Login using JWT)
-  Create documents with custom titles
-  Documents are private by default
-  Share documents with other users via email
-  Multiple users can edit the same document simultaneously
-  Real-time updates using Socket.IO
-  Secure access control at API and WebSocket levels
-  Clean and responsive UI using React

---

## All Project Screenshot
https://drive.google.com/drive/folders/1TkhMneG065ybOFovbpBtQqbl9-yty8YT?usp=sharing 


##  Tech Stack

### Frontend
- React (Vite)
- React Router DOM
- Axios
- Socket.IO Client
- CSS (Global styling)

### Backend
- Node.js
- Express.js
- MongoDB (Atlas)
- JWT Authentication
- Socket.IO

### Database
- MongoDB Atlas (Cloud)

---


##  Application Flow

1. User registers and logs in
2. JWT token is stored in browser
3. User lands on Dashboard
4. User can:
   - Create a new document
   - Open existing documents
   - Share documents with other users
5. Shared users can see the document in their dashboard
6. When multiple users open the same document:
   - They join the same Socket.IO room
   - All edits are synced in real time

---

##  Security Design

- JWT protects all API routes
- Documents are **private by default**
- Only owners can share documents
- Shared users are verified before access
- WebSocket rooms are protected by access checks

---

##  How Real-Time Collaboration Works

- Each document acts as a **Socket.IO room**
- Users editing the same document join the same room
- Changes are broadcast instantly to all connected users
- Content is saved in MongoDB on each update

---

##  Setup Instructions

### Prerequisites
- Node.js (v18+ recommended)
- MongoDB Atlas account
- Git

---

###  Backend Setup

```bash
cd backend
npm install
npm run dev

---


###  frontend Setup

cd frontend
npm install
npm run dev

###  Highlight skills

Demonstrates full-stack MERN skills
Real-time system design using WebSockets
Secure access control & authentication
Clean separation of frontend and backend
Scalable and extensible architecture

### Future Improvements

Role-based access (Viewer / Editor)
Version history
Rich-text editor (bold, italic, underline)
Cursor tracking
Deploy to cloud (Vercel + Render)

### Authors
Abhishek Patel
Balaram Dey
Bulbuli Boral
Rohit Raj
Trinetra Sinha
M.Tech CSE | Data Science & Full-Stack Enthusiast




