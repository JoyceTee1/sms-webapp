-- Run with sqlcmd -S .\SQLEXPRESS -E -C -i database\schema.sql
-- Creates missing objects only. It never drops an existing database or table.
IF DB_ID(N'StudentManagementDB') IS NULL CREATE DATABASE StudentManagementDB;
GO
USE StudentManagementDB;
GO

IF OBJECT_ID(N'dbo.Departments', N'U') IS NULL
CREATE TABLE dbo.Departments (
 DepartmentID int IDENTITY PRIMARY KEY, DeptCode char(4) NOT NULL UNIQUE,
 DeptName nvarchar(100) NOT NULL, Faculty nvarchar(100) NOT NULL,
 HeadOfDept nvarchar(100) NULL, Phone varchar(20) NULL, Email nvarchar(150) NULL,
 CreatedAt datetime2 NOT NULL DEFAULT sysdatetime()
);
IF OBJECT_ID(N'dbo.AcademicYears', N'U') IS NULL
CREATE TABLE dbo.AcademicYears (
 AcademicYearID int IDENTITY PRIMARY KEY, YearCode char(9) NOT NULL UNIQUE,
 StartDate date NOT NULL, EndDate date NOT NULL, Sem1Start date NOT NULL,
 Sem1End date NOT NULL, Sem2Start date NOT NULL, Sem2End date NOT NULL,
 IsCurrent bit NOT NULL DEFAULT 0, CHECK (EndDate > StartDate)
);
IF OBJECT_ID(N'dbo.Rooms', N'U') IS NULL
CREATE TABLE dbo.Rooms (
 RoomID int IDENTITY PRIMARY KEY, RoomCode varchar(10) NOT NULL UNIQUE,
 RoomName nvarchar(100) NOT NULL, Building nvarchar(100) NOT NULL,
 Floor tinyint NOT NULL DEFAULT 0, Capacity smallint NOT NULL,
 RoomType nvarchar(30) NOT NULL, HasProjector bit NOT NULL DEFAULT 1,
 HasComputers bit NOT NULL DEFAULT 0, IsAvailable bit NOT NULL DEFAULT 1,
 CHECK (Capacity > 0), CHECK (RoomType IN ('Lecture','Lab','Seminar','Office','Studio'))
);
IF OBJECT_ID(N'dbo.Students', N'U') IS NULL
CREATE TABLE dbo.Students (
 StudentID int IDENTITY PRIMARY KEY, StudentNumber varchar(12) NOT NULL UNIQUE,
 FirstName nvarchar(80) NOT NULL, LastName nvarchar(80) NOT NULL,
 DateOfBirth date NOT NULL, Gender char(1) NOT NULL,
 Email nvarchar(150) NOT NULL UNIQUE, Phone varchar(20) NULL, Address nvarchar(300) NULL,
 DepartmentID int NOT NULL REFERENCES dbo.Departments(DepartmentID),
 EnrolmentYear int NOT NULL, ProgrammeLevel nvarchar(20) NOT NULL,
 Status nvarchar(20) NOT NULL DEFAULT 'Active',
 CreatedAt datetime2 NOT NULL DEFAULT sysdatetime(),
 CHECK (Gender IN ('M','F','O')),
 CHECK (ProgrammeLevel IN ('BSc','MSc','PhD','Foundation')),
 CHECK (Status IN ('Active','Suspended','Graduated','Withdrawn')),
 CHECK (EnrolmentYear BETWEEN 2000 AND 2100)
);
IF OBJECT_ID(N'dbo.Lecturers', N'U') IS NULL
CREATE TABLE dbo.Lecturers (
 LecturerID int IDENTITY PRIMARY KEY, StaffNumber varchar(12) NOT NULL UNIQUE,
 FirstName nvarchar(80) NOT NULL, LastName nvarchar(80) NOT NULL,
 Title nvarchar(20) NULL, Email nvarchar(150) NOT NULL UNIQUE, Phone varchar(20) NULL,
 DepartmentID int NOT NULL REFERENCES dbo.Departments(DepartmentID),
 Specialisation nvarchar(200) NULL, HireDate date NOT NULL,
 IsActive bit NOT NULL DEFAULT 1, CreatedAt datetime2 NOT NULL DEFAULT sysdatetime()
);
IF OBJECT_ID(N'dbo.Courses', N'U') IS NULL
CREATE TABLE dbo.Courses (
 CourseID int IDENTITY PRIMARY KEY, CourseCode varchar(10) NOT NULL UNIQUE,
 CourseName nvarchar(200) NOT NULL,
 DepartmentID int NOT NULL REFERENCES dbo.Departments(DepartmentID),
 LecturerID int NOT NULL REFERENCES dbo.Lecturers(LecturerID),
 Credits tinyint NOT NULL, Level tinyint NOT NULL, Semester tinyint NOT NULL,
 MaxStudents int NOT NULL DEFAULT 30, Description nvarchar(500) NULL,
 IsActive bit NOT NULL DEFAULT 1,
 CHECK (Credits IN (15,30,60)), CHECK (Level BETWEEN 4 AND 8),
 CHECK (Semester IN (1,2)), CHECK (MaxStudents > 0)
);
IF OBJECT_ID(N'dbo.Enrolments', N'U') IS NULL
CREATE TABLE dbo.Enrolments (
 EnrolmentID int IDENTITY PRIMARY KEY,
 StudentID int NOT NULL REFERENCES dbo.Students(StudentID),
 CourseID int NOT NULL REFERENCES dbo.Courses(CourseID),
 AcademicYear char(9) NOT NULL, Semester tinyint NOT NULL,
 EnrolmentDate date NOT NULL DEFAULT CAST(sysdatetime() AS date),
 Status nvarchar(20) NOT NULL DEFAULT 'Active',
 CONSTRAINT UQ_Enrolments_StudentCourseYear UNIQUE (StudentID,CourseID,AcademicYear),
 CHECK (Semester IN (1,2)), CHECK (Status IN ('Active','Withdrawn','Completed','Failed'))
);
IF OBJECT_ID(N'dbo.Assessments', N'U') IS NULL
CREATE TABLE dbo.Assessments (
 AssessmentID int IDENTITY PRIMARY KEY,
 CourseID int NOT NULL REFERENCES dbo.Courses(CourseID),
 AssessmentName nvarchar(150) NOT NULL, AssessmentType nvarchar(50) NOT NULL,
 MaxMarks decimal(5,2) NOT NULL, Weighting decimal(5,2) NOT NULL,
 DueDate date NULL, CHECK (MaxMarks > 0), CHECK (Weighting BETWEEN 0 AND 100),
 CONSTRAINT UQ_Assessments_CourseName UNIQUE (CourseID,AssessmentName)
);
IF OBJECT_ID(N'dbo.Grades', N'U') IS NULL
CREATE TABLE dbo.Grades (
 GradeID int IDENTITY PRIMARY KEY,
 EnrolmentID int NOT NULL REFERENCES dbo.Enrolments(EnrolmentID),
 AssessmentID int NOT NULL REFERENCES dbo.Assessments(AssessmentID),
 MarksObtained decimal(5,2) NOT NULL,
 GradedBy int NULL REFERENCES dbo.Lecturers(LecturerID),
 GradedAt datetime2 NOT NULL DEFAULT sysdatetime(), Comments nvarchar(500) NULL,
 CONSTRAINT UQ_Grades_EnrolmentAssessment UNIQUE (EnrolmentID,AssessmentID),
 CHECK (MarksObtained >= 0)
);
IF OBJECT_ID(N'dbo.Timetable', N'U') IS NULL
CREATE TABLE dbo.Timetable (
 TimetableID int IDENTITY PRIMARY KEY,
 CourseID int NOT NULL REFERENCES dbo.Courses(CourseID),
 RoomID int NOT NULL REFERENCES dbo.Rooms(RoomID),
 LecturerID int NOT NULL REFERENCES dbo.Lecturers(LecturerID),
 AcademicYearID int NOT NULL REFERENCES dbo.AcademicYears(AcademicYearID),
 DayOfWeek tinyint NOT NULL, StartTime time(0) NOT NULL, EndTime time(0) NOT NULL,
 SessionType nvarchar(20) NOT NULL DEFAULT 'Lecture',
 WeekPattern nvarchar(10) NOT NULL DEFAULT 'Weekly',
 CONSTRAINT UQ_Timetable_RoomSlot UNIQUE (RoomID,AcademicYearID,DayOfWeek,StartTime),
 CHECK (DayOfWeek BETWEEN 1 AND 7), CHECK (EndTime > StartTime),
 CHECK (SessionType IN ('Lecture','Lab','Tutorial','Workshop')),
 CHECK (WeekPattern IN ('Weekly','Odd','Even'))
);
IF OBJECT_ID(N'dbo.Attendance', N'U') IS NULL
CREATE TABLE dbo.Attendance (
 AttendanceID int IDENTITY PRIMARY KEY,
 StudentID int NOT NULL REFERENCES dbo.Students(StudentID),
 TimetableID int NOT NULL REFERENCES dbo.Timetable(TimetableID),
 SessionDate date NOT NULL, Status nvarchar(20) NOT NULL DEFAULT 'Present',
 RecordedBy int NULL REFERENCES dbo.Lecturers(LecturerID),
 Notes nvarchar(300) NULL, RecordedAt datetime2 NOT NULL DEFAULT sysdatetime(),
 CONSTRAINT UQ_Attendance_StudentSession UNIQUE (StudentID,TimetableID,SessionDate),
 CHECK (Status IN ('Present','Absent','Late','Excused'))
);
IF OBJECT_ID(N'dbo.LibraryBooks', N'U') IS NULL
CREATE TABLE dbo.LibraryBooks (
 BookID int IDENTITY PRIMARY KEY, ISBN varchar(20) NOT NULL UNIQUE,
 Title nvarchar(300) NOT NULL, Author nvarchar(200) NOT NULL,
 Publisher nvarchar(150) NULL, PublishedYear smallint NULL,
 Edition nvarchar(20) NULL, Category nvarchar(80) NOT NULL,
 TotalCopies smallint NOT NULL DEFAULT 1, AvailableCopies smallint NOT NULL DEFAULT 1,
 Location nvarchar(50) NULL, IsDigital bit NOT NULL DEFAULT 0,
 CHECK (TotalCopies >= 0 AND AvailableCopies BETWEEN 0 AND TotalCopies)
);
IF OBJECT_ID(N'dbo.LibraryLoans', N'U') IS NULL
CREATE TABLE dbo.LibraryLoans (
 LoanID int IDENTITY PRIMARY KEY,
 BookID int NOT NULL REFERENCES dbo.LibraryBooks(BookID),
 StudentID int NOT NULL REFERENCES dbo.Students(StudentID),
 LoanDate date NOT NULL DEFAULT CAST(sysdatetime() AS date), DueDate date NOT NULL,
 ReturnDate date NULL, RenewCount tinyint NOT NULL DEFAULT 0,
 Status nvarchar(20) NOT NULL DEFAULT 'Active', FineDue decimal(6,2) NOT NULL DEFAULT 0,
 CHECK (DueDate >= LoanDate), CHECK (ReturnDate IS NULL OR ReturnDate >= LoanDate),
 CHECK (Status IN ('Active','Returned','Overdue','Lost')),
 CHECK (RenewCount <= 3), CHECK (FineDue >= 0)
);
IF OBJECT_ID(N'dbo.StudentFees', N'U') IS NULL
CREATE TABLE dbo.StudentFees (
 FeeID int IDENTITY PRIMARY KEY,
 AcademicYearID int NOT NULL REFERENCES dbo.AcademicYears(AcademicYearID),
 ProgrammeLevel nvarchar(20) NOT NULL, FeeType nvarchar(50) NOT NULL,
 Amount decimal(10,2) NOT NULL, Currency char(3) NOT NULL CONSTRAINT DF_StudentFees_Currency DEFAULT 'SLE',
 DueDate date NOT NULL, Description nvarchar(300) NULL,
 CONSTRAINT UQ_StudentFees_Schedule UNIQUE (AcademicYearID,ProgrammeLevel,FeeType),
 CHECK (Amount > 0), CHECK (ProgrammeLevel IN ('BSc','MSc','PhD','Foundation'))
);
IF OBJECT_ID(N'dbo.FeePayments', N'U') IS NULL
CREATE TABLE dbo.FeePayments (
 PaymentID int IDENTITY PRIMARY KEY,
 StudentID int NOT NULL REFERENCES dbo.Students(StudentID),
 FeeID int NOT NULL REFERENCES dbo.StudentFees(FeeID),
 AmountPaid decimal(10,2) NOT NULL,
 PaymentDate date NOT NULL DEFAULT CAST(sysdatetime() AS date),
 PaymentMethod nvarchar(30) NOT NULL, TransactionRef varchar(50) NULL,
 RecordedBy nvarchar(100) NULL, Notes nvarchar(300) NULL,
 CHECK (AmountPaid > 0),
 CHECK (PaymentMethod IN ('BankTransfer','Card','Bursary','Scholarship','Waiver','Cash'))
);
IF OBJECT_ID(N'dbo.SystemUsers', N'U') IS NULL
CREATE TABLE dbo.SystemUsers (
 UserID int IDENTITY PRIMARY KEY, Username nvarchar(80) NOT NULL UNIQUE,
 PasswordHash nvarchar(255) NOT NULL, FullName nvarchar(150) NOT NULL,
 Role nvarchar(20) NOT NULL, IsActive bit NOT NULL DEFAULT 1,
 CreatedAt datetime2 NOT NULL DEFAULT sysdatetime(),
 CHECK (Role IN ('Admin','Academic','Librarian','Finance'))
);
IF OBJECT_ID(N'dbo.RevokedTokens', N'U') IS NULL
CREATE TABLE dbo.RevokedTokens (
 TokenID uniqueidentifier NOT NULL PRIMARY KEY,
 ExpiresAt datetime2 NOT NULL
);
GO
CREATE OR ALTER VIEW dbo.vw_StudentEnrolmentSummary AS
SELECT s.StudentID,s.StudentNumber,s.FirstName+' '+s.LastName AS FullName,
 s.ProgrammeLevel,s.Status AS StudentStatus,d.DeptName AS Department,
 c.CourseCode,c.CourseName,e.AcademicYear,e.Semester,e.Status AS EnrolmentStatus,e.EnrolmentDate
FROM dbo.Students s JOIN dbo.Departments d ON d.DepartmentID=s.DepartmentID
JOIN dbo.Enrolments e ON e.StudentID=s.StudentID JOIN dbo.Courses c ON c.CourseID=e.CourseID;
GO
CREATE OR ALTER VIEW dbo.vw_CourseGradeSummary AS
SELECT c.CourseCode,c.CourseName,s.StudentNumber,s.FirstName+' '+s.LastName AS StudentName,
 a.AssessmentName,a.AssessmentType,a.MaxMarks,a.Weighting,g.MarksObtained,
 CAST(ROUND(g.MarksObtained/a.MaxMarks*a.Weighting,2) AS decimal(6,2)) AS WeightedScore,
 CASE WHEN g.MarksObtained/a.MaxMarks*100>=70 THEN 'Distinction'
 WHEN g.MarksObtained/a.MaxMarks*100>=60 THEN 'Merit'
 WHEN g.MarksObtained/a.MaxMarks*100>=50 THEN 'Pass' ELSE 'Fail' END AS GradeBand,
 l.Title+' '+l.LastName AS GradedBy
FROM dbo.Grades g JOIN dbo.Enrolments e ON e.EnrolmentID=g.EnrolmentID
JOIN dbo.Students s ON s.StudentID=e.StudentID JOIN dbo.Courses c ON c.CourseID=e.CourseID
JOIN dbo.Assessments a ON a.AssessmentID=g.AssessmentID
LEFT JOIN dbo.Lecturers l ON l.LecturerID=g.GradedBy;
GO
CREATE OR ALTER VIEW dbo.vw_DepartmentStats AS
SELECT d.DepartmentID,d.DeptCode,d.DeptName,
 (SELECT COUNT(*) FROM dbo.Students s WHERE s.DepartmentID=d.DepartmentID AND s.Status='Active') AS TotalStudents,
 (SELECT COUNT(*) FROM dbo.Courses c WHERE c.DepartmentID=d.DepartmentID AND c.IsActive=1) AS TotalCourses,
 (SELECT COUNT(*) FROM dbo.Lecturers l WHERE l.DepartmentID=d.DepartmentID AND l.IsActive=1) AS TotalLecturers
FROM dbo.Departments d;
GO
CREATE OR ALTER PROCEDURE dbo.usp_EnrolStudent
 @StudentNumber varchar(12), @CourseCode varchar(10), @AcademicYear char(9), @Semester tinyint
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 BEGIN TRANSACTION;
 DECLARE @StudentID int,@CourseID int,@Capacity int;
 SELECT @StudentID=StudentID FROM dbo.Students WHERE StudentNumber=@StudentNumber AND Status='Active';
 SELECT @CourseID=CourseID,@Capacity=MaxStudents FROM dbo.Courses WITH (UPDLOCK,HOLDLOCK)
  WHERE CourseCode=@CourseCode AND IsActive=1;
 IF @StudentID IS NULL OR @CourseID IS NULL BEGIN ROLLBACK; THROW 50001,'Active student or course not found.',1; END;
 IF @Semester NOT IN (1,2) BEGIN ROLLBACK; THROW 50002,'Invalid semester.',1; END;
 IF NOT EXISTS (SELECT 1 FROM dbo.AcademicYears WHERE YearCode=@AcademicYear)
  BEGIN ROLLBACK; THROW 50003,'Academic year not found.',1; END;
 IF EXISTS (SELECT 1 FROM dbo.Enrolments WHERE StudentID=@StudentID AND CourseID=@CourseID AND AcademicYear=@AcademicYear)
  BEGIN ROLLBACK; THROW 50004,'Student already has an enrolment for this course and year.',1; END;
 IF (SELECT COUNT(*) FROM dbo.Enrolments WHERE CourseID=@CourseID AND AcademicYear=@AcademicYear AND Status='Active') >= @Capacity
  BEGIN ROLLBACK; THROW 50005,'Course is full.',1; END;
 INSERT dbo.Enrolments(StudentID,CourseID,AcademicYear,Semester) VALUES(@StudentID,@CourseID,@AcademicYear,@Semester);
 SELECT CAST(SCOPE_IDENTITY() AS int) AS EnrolmentID;
 COMMIT TRANSACTION;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_RecordGrade
 @EnrolmentID int,@AssessmentID int,@MarksObtained decimal(5,2),@GradedBy int=NULL,@Comments nvarchar(500)=NULL
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 DECLARE @MaxMarks decimal(5,2);
 SELECT @MaxMarks=a.MaxMarks FROM dbo.Assessments a
 JOIN dbo.Enrolments e ON e.CourseID=a.CourseID
 WHERE a.AssessmentID=@AssessmentID AND e.EnrolmentID=@EnrolmentID AND e.Status='Active';
 IF @MaxMarks IS NULL THROW 50010,'Assessment or active enrolment not found.',1;
 IF @MarksObtained<0 OR @MarksObtained>@MaxMarks THROW 50011,'Mark is outside assessment range.',1;
 UPDATE dbo.Grades SET MarksObtained=@MarksObtained,GradedBy=@GradedBy,
  Comments=@Comments,GradedAt=sysdatetime()
  WHERE EnrolmentID=@EnrolmentID AND AssessmentID=@AssessmentID;
 IF @@ROWCOUNT=0 INSERT dbo.Grades(EnrolmentID,AssessmentID,MarksObtained,GradedBy,Comments)
  VALUES(@EnrolmentID,@AssessmentID,@MarksObtained,@GradedBy,@Comments);
END;
GO
