-- Optional fictional demonstration data. Safe to rerun.
USE StudentManagementDB;
GO
IF NOT EXISTS (SELECT 1 FROM dbo.Departments WHERE DeptCode='CSCI')
 INSERT dbo.Departments(DeptCode,DeptName,Faculty,HeadOfDept)
 VALUES('CSCI','Computer Science','Engineering and Technology','Dr A. Fofanah');
IF NOT EXISTS (SELECT 1 FROM dbo.Departments WHERE DeptCode='MATH')
 INSERT dbo.Departments(DeptCode,DeptName,Faculty) VALUES('MATH','Mathematics and Statistics','Science');
IF NOT EXISTS (SELECT 1 FROM dbo.Departments WHERE DeptCode='BUSI')
 INSERT dbo.Departments(DeptCode,DeptName,Faculty) VALUES('BUSI','Business and Management','Business');

IF NOT EXISTS (SELECT 1 FROM dbo.AcademicYears WHERE YearCode='2026/2027')
 INSERT dbo.AcademicYears(YearCode,StartDate,EndDate,Sem1Start,Sem1End,Sem2Start,Sem2End,IsCurrent)
 VALUES('2026/2027','2026-09-07','2027-07-30','2026-09-07','2027-01-22','2027-01-25','2027-07-30',1);
IF NOT EXISTS (SELECT 1 FROM dbo.Rooms WHERE RoomCode='LT-01')
 INSERT dbo.Rooms(RoomCode,RoomName,Building,Capacity,RoomType)
 VALUES('LT-01','Lecture Theatre 1','Main Building',120,'Lecture');
IF NOT EXISTS (SELECT 1 FROM dbo.Rooms WHERE RoomCode='LAB-CS1')
 INSERT dbo.Rooms(RoomCode,RoomName,Building,Floor,Capacity,RoomType,HasComputers)
 VALUES('LAB-CS1','Computer Science Lab','Tech Hub',1,40,'Lab',1);

DECLARE @cs int=(SELECT DepartmentID FROM dbo.Departments WHERE DeptCode='CSCI');
DECLARE @math int=(SELECT DepartmentID FROM dbo.Departments WHERE DeptCode='MATH');
IF NOT EXISTS (SELECT 1 FROM dbo.Lecturers WHERE StaffNumber='LEC-001')
 INSERT dbo.Lecturers(StaffNumber,FirstName,LastName,Title,Email,DepartmentID,HireDate)
 VALUES('LEC-001','Amara','Fofanah','Dr','amara.fofanah@example.edu',@cs,'2015-09-01');
IF NOT EXISTS (SELECT 1 FROM dbo.Lecturers WHERE StaffNumber='LEC-002')
 INSERT dbo.Lecturers(StaffNumber,FirstName,LastName,Title,Email,DepartmentID,HireDate)
 VALUES('LEC-002','Brian','Johnson','Prof','brian.johnson@example.edu',@math,'2010-01-15');
IF NOT EXISTS (SELECT 1 FROM dbo.Students WHERE StudentNumber='STU-2026-001')
 INSERT dbo.Students(StudentNumber,FirstName,LastName,DateOfBirth,Gender,Email,DepartmentID,EnrolmentYear,ProgrammeLevel)
 VALUES('STU-2026-001','James','Koroma','2000-05-14','M','james.koroma@example.edu',@cs,2026,'MSc');
IF NOT EXISTS (SELECT 1 FROM dbo.Students WHERE StudentNumber='STU-2026-002')
 INSERT dbo.Students(StudentNumber,FirstName,LastName,DateOfBirth,Gender,Email,DepartmentID,EnrolmentYear,ProgrammeLevel)
 VALUES('STU-2026-002','Fatima','Sesay','1999-11-22','F','fatima.sesay@example.edu',@cs,2026,'MSc');
IF NOT EXISTS (SELECT 1 FROM dbo.Students WHERE StudentNumber='STU-2026-003')
 INSERT dbo.Students(StudentNumber,FirstName,LastName,DateOfBirth,Gender,Email,DepartmentID,EnrolmentYear,ProgrammeLevel)
 VALUES('STU-2026-003','Aminata','Conteh','2000-07-30','F','aminata.conteh@example.edu',@math,2026,'BSc');
DECLARE @lecturer int=(SELECT LecturerID FROM dbo.Lecturers WHERE StaffNumber='LEC-001');
IF NOT EXISTS (SELECT 1 FROM dbo.Courses WHERE CourseCode='CSD624')
 INSERT dbo.Courses(CourseCode,CourseName,DepartmentID,LecturerID,Credits,Level,Semester,MaxStudents,Description)
 VALUES('CSD624','Advanced Database Management',@cs,@lecturer,30,7,1,20,'Relational design, SQL and data management.');
IF NOT EXISTS (SELECT 1 FROM dbo.Courses WHERE CourseCode='CSD601')
 INSERT dbo.Courses(CourseCode,CourseName,DepartmentID,LecturerID,Credits,Level,Semester,MaxStudents)
 VALUES('CSD601','Research Methods in Computing',@cs,@lecturer,30,7,1,20);
DECLARE @course int=(SELECT CourseID FROM dbo.Courses WHERE CourseCode='CSD624');
IF NOT EXISTS (SELECT 1 FROM dbo.Assessments WHERE CourseID=@course AND AssessmentName='Database Design Assignment')
 INSERT dbo.Assessments(CourseID,AssessmentName,AssessmentType,MaxMarks,Weighting,DueDate)
 VALUES(@course,'Database Design Assignment','Coursework',100,40,'2026-12-15');
IF NOT EXISTS (SELECT 1 FROM dbo.Assessments WHERE CourseID=@course AND AssessmentName='Final Written Examination')
 INSERT dbo.Assessments(CourseID,AssessmentName,AssessmentType,MaxMarks,Weighting,DueDate)
 VALUES(@course,'Final Written Examination','Exam',100,60,'2027-01-20');
DECLARE @room int=(SELECT RoomID FROM dbo.Rooms WHERE RoomCode='LT-01');
DECLARE @year int=(SELECT AcademicYearID FROM dbo.AcademicYears WHERE YearCode='2026/2027');
IF NOT EXISTS (SELECT 1 FROM dbo.Timetable WHERE CourseID=@course AND AcademicYearID=@year)
 INSERT dbo.Timetable(CourseID,RoomID,LecturerID,AcademicYearID,DayOfWeek,StartTime,EndTime)
 VALUES(@course,@room,@lecturer,@year,1,'09:00','11:00');
DECLARE @student int=(SELECT StudentID FROM dbo.Students WHERE StudentNumber='STU-2026-001');
IF NOT EXISTS (SELECT 1 FROM dbo.Enrolments WHERE StudentID=@student AND CourseID=@course AND AcademicYear='2026/2027')
 INSERT dbo.Enrolments(StudentID,CourseID,AcademicYear,Semester) VALUES(@student,@course,'2026/2027',1);
SET @student=(SELECT StudentID FROM dbo.Students WHERE StudentNumber='STU-2026-002');
IF NOT EXISTS (SELECT 1 FROM dbo.Enrolments WHERE StudentID=@student AND CourseID=@course AND AcademicYear='2026/2027')
 INSERT dbo.Enrolments(StudentID,CourseID,AcademicYear,Semester) VALUES(@student,@course,'2026/2027',1);

IF NOT EXISTS (SELECT 1 FROM dbo.LibraryBooks WHERE ISBN='978-1-292-26198-4')
 INSERT dbo.LibraryBooks(ISBN,Title,Author,Publisher,PublishedYear,Category,TotalCopies,AvailableCopies,Location)
 VALUES('978-1-292-26198-4','Database System Concepts','Silberschatz, Korth, Sudarshan','McGraw-Hill',2019,'Computing',3,3,'A1-DB-001');
IF NOT EXISTS (SELECT 1 FROM dbo.LibraryBooks WHERE ISBN='978-0-13-597197-1')
 INSERT dbo.LibraryBooks(ISBN,Title,Author,Publisher,PublishedYear,Category,TotalCopies,AvailableCopies,Location)
 VALUES('978-0-13-597197-1','The Pragmatic Programmer','Thomas and Hunt','Addison-Wesley',2019,'Computing',2,2,'A2-SE-001');
IF NOT EXISTS (SELECT 1 FROM dbo.StudentFees WHERE AcademicYearID=@year AND ProgrammeLevel='MSc' AND FeeType='Tuition')
 INSERT dbo.StudentFees(AcademicYearID,ProgrammeLevel,FeeType,Amount,Currency,DueDate,Description)
 VALUES(@year,'MSc','Tuition',25000,'SLE','2026-10-01','Fictional sample fee in new leones (SLE); replace with your institution''s approved amount.');
IF NOT EXISTS (SELECT 1 FROM dbo.StudentFees WHERE AcademicYearID=@year AND ProgrammeLevel='MSc' AND FeeType='Registration')
 INSERT dbo.StudentFees(AcademicYearID,ProgrammeLevel,FeeType,Amount,Currency,DueDate,Description)
 VALUES(@year,'MSc','Registration',500,'SLE','2026-09-07','Fictional sample fee in new leones (SLE); replace with your institution''s approved amount.');
IF NOT EXISTS (SELECT 1 FROM dbo.StudentFees WHERE AcademicYearID=@year AND ProgrammeLevel='BSc' AND FeeType='Tuition')
 INSERT dbo.StudentFees(AcademicYearID,ProgrammeLevel,FeeType,Amount,Currency,DueDate,Description)
 VALUES(@year,'BSc','Tuition',20000,'SLE','2026-10-01','Fictional sample fee in new leones (SLE); replace with your institution''s approved amount.');
