process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const app = require('../backend/server');
const { getPool, pool } = require('../backend/db');

test('academic workflow, library, fees, and logout', { timeout: 60000 }, async () => {
  const db = await getPool();
  const suffix = crypto.randomBytes(4).toString('hex');
  const username = `test_${suffix}`;
  const studentNumber = `T${suffix}`;
  const password = crypto.randomBytes(20).toString('hex');
  let studentId, enrolmentId, loanId, paymentId, sessionId;
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  let token;
  async function call(method, route, body, expected = 200) {
    const response = await fetch(`${base}/api${route}`, { method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? {'Content-Type':'application/json'} : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = response.status === 204 ? null : await response.json();
    assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(data)}`);
    return data;
  }
  try {
    await db.request().input('username',username).input('hash',await bcrypt.hash(password,10))
      .query("INSERT dbo.SystemUsers(Username,PasswordHash,FullName,Role) VALUES(@username,@hash,'Integration Test','Admin')");
    const login = await call('POST','/auth/login',{username,password});
    token = login.token;
    assert.equal(login.user.role,'Admin');
    const meta = await call('GET','/meta');
    assert.ok(meta.departments.length >= 1);
    const courses = await call('GET','/courses');
    const course = courses.find(c => c.CourseCode === 'CSD624');
    assert.ok(course);
    const added = await call('POST','/students',{
      StudentNumber:studentNumber,FirstName:'Test',LastName:'Student',DateOfBirth:'2000-01-01',Gender:'O',
      Email:`${username}@example.edu`,DepartmentID:meta.departments[0].DepartmentID,
      EnrolmentYear:2026,ProgrammeLevel:'MSc',Phone:'',Address:''
    },201);
    studentId = added.StudentID;
    const student = await call('GET',`/students/${studentId}`);
    assert.equal(student.StudentNumber,studentNumber);
    const list = await call('GET',`/students?search=${studentNumber}`);
    assert.equal(list.total,1);
    const enrolled = await call('POST','/enrolments',{
      studentNumber,courseId:course.CourseID,academicYear:'2026/2027',semester:1
    },201);
    enrolmentId = enrolled.EnrolmentID;
    const assessments = await call('GET',`/grades/assessments/${course.CourseID}`);
    assert.ok(assessments.length);
    await call('POST','/grades',{enrolmentId,assessmentId:assessments[0].AssessmentID,marksObtained:75});
    const sheet = await call('GET',`/grades?courseId=${course.CourseID}&assessmentId=${assessments[0].AssessmentID}`);
    assert.equal(sheet.students.find(s=>s.EnrolmentID===enrolmentId).GradeBand,'Distinction');
    const attendance = await call('GET',`/attendance?courseId=${course.CourseID}&date=2026-12-07`);
    sessionId = attendance.timetableId;
    await call('POST','/attendance/bulk',{records:[{studentId,timetableId:sessionId,sessionDate:'2026-12-07',status:'Present',notes:''}]});
    const updatedAttendance = await call('GET',`/attendance?courseId=${course.CourseID}&date=2026-12-07`);
    assert.equal(updatedAttendance.existing.find(a=>a.StudentID===studentId).Status,'Present');
    const books = await call('GET','/library/books?search=Database');
    const book = books[0]; assert.ok(book);
    const loan = await call('POST','/library/loans',{bookId:book.BookID,studentNumber,dueDate:'2027-01-01'},201);
    loanId = loan.LoanID;
    await call('PATCH',`/library/loans/${loanId}/return`);
    const fees = await call('GET',`/fees/student-balance?search=${studentNumber}`);
    const fee = fees[0].fees[0]; assert.ok(fee.Balance > 0);
    assert.equal(fee.Currency, 'SLE');
    const payment = await call('POST','/fees/payments',{studentId,feeId:fee.FeeID,amountPaid:10,paymentMethod:'Cash'},201);
    paymentId = payment.PaymentID;
    const updatedFees = await call('GET',`/fees/student-balance?search=${studentNumber}`);
    assert.equal(updatedFees[0].fees.find(f=>f.FeeID===fee.FeeID).AmountPaid,10);
    await call('POST','/auth/logout',null,204);
    await call('GET','/meta',null,401);
  } finally {
    const run = (query, params={}) => {
      const req=db.request();for(const [key,value] of Object.entries(params))req.input(key,value);return req.query(query);
    };
    if (paymentId) await run('DELETE FROM dbo.FeePayments WHERE PaymentID=@id',{id:paymentId});
    if (studentId) await run('DELETE FROM dbo.Attendance WHERE StudentID=@id',{id:studentId});
    if (loanId) await run('DELETE FROM dbo.LibraryLoans WHERE LoanID=@id',{id:loanId});
    if (enrolmentId) {
      await run('DELETE FROM dbo.Grades WHERE EnrolmentID=@id',{id:enrolmentId});
      await run('DELETE FROM dbo.Enrolments WHERE EnrolmentID=@id',{id:enrolmentId});
    }
    if (studentId) await run('DELETE FROM dbo.Students WHERE StudentID=@id',{id:studentId});
    await run('DELETE FROM dbo.SystemUsers WHERE Username=@username',{username});
    await new Promise(resolve=>server.close(resolve));
    await pool.close();
  }
});
