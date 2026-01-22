# YXN Backend

A scalable **Node.js + TypeScript backend** built with **Express**, **Prisma ORM**, **JWT authentication**, and **Socket.IO** for real-time features.  
This project follows a clean, modular architecture suitable for production use and team collaboration.

---

## 🧩 Tech Stack

- Node.js
- TypeScript
- Express.js
- Prisma ORM
- PostgreSQL (via Prisma)
- JWT Authentication
- Socket.IO (real-time communication)
- Nodemailer (email services)
- bcryptjs (password hashing)
- dotenv (environment variables)

---

## 📁 Project Structure

```txt
yxn-backend/
├── prisma/                # Prisma schema & migrations
├── src/
│   ├── config/            # App & environment configuration
│   ├── controllers/       # Request handlers
│   ├── middleware/        # Auth & request middleware
│   ├── models/            # Data models & Prisma access
│   ├── routes/            # API route definitions
│   ├── services/          # Business logic layer
│   ├── sockets/           # Socket.IO events & handlers
│   ├── types/             # TypeScript types & interfaces
│   ├── utils/             # Helper & utility functions
│   └── index.ts           # App entry point
├── .env                   # Environment variables
├── package.json
├── tsconfig.json
└── README.md
⚙️ Installation & Setup
1. Clone the repository
bash
Copy code
git clone <repository-url>
cd yxn-backend
2. Install dependencies
bash
Copy code
npm install
3. Configure environment variables
Create a .env file in the root directory:

env
Copy code
PORT=5000
DATABASE_URL="your_database_connection_string"
JWT_SECRET="your_jwt_secret"
EMAIL_USER="your_email_address"
EMAIL_PASS="your_email_password"
🗄️ Database Setup (Prisma)
Generate Prisma client
bash
Copy code
npx prisma generate
Run database migrations
bash
Copy code
npx prisma migrate dev
🚀 Running the Project
Development mode
bash
Copy code
npm run dev
Build for production
bash
Copy code
npm run build
Start production server
bash
Copy code
npm start
🔐 Authentication
JWT-based authentication

Secure password hashing using bcrypt

Middleware-protected routes

Token-based authorization flow

🔌 Real-Time Communication
This project uses Socket.IO to support:

Real-time user connections

Live updates and events

Interactive or multiplayer features

Socket logic is managed inside the src/sockets directory.

📬 Email Functionality
Powered by Nodemailer

Supports OTPs, verification emails, and notifications

Configured via environment variables

🧠 Architecture Overview
Controller–Service pattern

Strong TypeScript typing

Clear separation of concerns

Scalable and maintainable codebase

Easy to extend with additional services or APIs

🧪 Testing
Automated tests are not yet included.
Recommended tools: Jest or Vitest.

📦 Available Scripts
json
Copy code
{
  "dev": "nodemon src/index.ts",
  "build": "tsc",
  "start": "node dist/index.js"
}
📄 License
This project is licensed under the ISC License.

👤 Author
Robert Oluwaseun
Fullstack & Backend Engineer

Built with clean architecture, scalability, and performance in mind.

markdown
Copy code

If you want, I can:
- Make this **more corporate / enterprise**
- Add an **API endpoints** section
- Add **Swagger/OpenAPI documentation**
- Optimize it specifically for **interview or assessment submission**

Just say the word.