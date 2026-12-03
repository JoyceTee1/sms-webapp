# Student Management System

A local academic management portal based on the two CSD624 tutorials supplied for this project. The PDFs stay local and are excluded from Git. The app uses HTML, CSS, vanilla JavaScript, Express, and SQL Server. The database schema includes the tutorial's 15 academic tables plus `SystemUsers` for login and `RevokedTokens` for logout.

## Local setup

Requires Node.js 20+, SQL Server Express, SQL Server Management Studio or `sqlcmd`, and Windows authentication access to the SQL instance.

1. Install packages: `npm install`
2. Create the database: `sqlcmd -S .\SQLEXPRESS -E -C -b -i database\schema.sql`
3. Add fictional demonstration data: `sqlcmd -S .\SQLEXPRESS -E -C -b -i database\seed.sql`
4. Copy `.env.example` to `.env`, then replace `JWT_SECRET` with a random 32-byte or longer value. The local instance uses `DB_SERVER=.\SQLEXPRESS`.
5. Create your first administrator account: `npm run create-admin`. The password is entered in the terminal and stored only as a bcrypt hash.
6. Start the app: `npm start`, then open [http://localhost:3000](http://localhost:3000).

The schema and seed scripts may be rerun. They do not drop existing records. Do not commit `.env` or `node_modules`.

Fees and overdue library fines are displayed in Sierra Leonean new leones (`SLE`, shown as `Le`). The seeded fee schedules (MSc tuition Le 25,000; MSc registration Le 500; BSc tuition Le 20,000) are fictional examples, not approved rates or GBP conversions. The overdue fine calculation uses an illustrative Le 0.20 per day; set the institutional rate before use. For databases created before this change, run `sqlcmd -S .\SQLEXPRESS -E -C -b -d StudentManagementDB -i database\leones-migration.sql` before starting the app. The migration changes only untouched example GBP rows with no payments; other fee records need manual review.

## Modules

- Dashboard: live counts, enrolment chart, grade distribution, recent enrolments.
- Students: search, filters, pagination, add/edit, status, transcript, CSV export.
- Courses: catalogue, capacity, add/edit, enrol students.
- Grades: assessment sheets and mark entry.
- Attendance: timetable based session sheets and bulk save.
- Library: book search, issue loans, overdue fines, returns.
- Fees: current-year balance lookup and payment recording.

All API routes except `/api/auth/login` require a JWT bearer token. The API uses parameterized SQL and validates user input. The demo seed contains fictional students and example.edu email addresses.

## Tests

Run `npm test` for API workflow checks. The tests use a temporary user and clean up records they create. They need a running local SQL Server and the configured `.env` file.
