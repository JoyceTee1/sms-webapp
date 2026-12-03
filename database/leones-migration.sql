-- Run once (safe to rerun) on databases created before SLE became the default.
-- Only the untouched fictional tutorial fee rows are replaced. No paid or edited
-- schedule is converted or relabelled; review those separately if present.
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @defaultName sysname;
SELECT @defaultName = dc.name
FROM sys.default_constraints dc
JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
WHERE dc.parent_object_id = OBJECT_ID(N'dbo.StudentFees') AND c.name = N'Currency';

IF @defaultName IS NOT NULL AND @defaultName <> N'DF_StudentFees_Currency'
BEGIN
  DECLARE @dropSql nvarchar(max) = N'ALTER TABLE dbo.StudentFees DROP CONSTRAINT ' + QUOTENAME(@defaultName);
  EXEC sp_executesql @dropSql;
END;

IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'dbo.StudentFees')
               AND name = N'DF_StudentFees_Currency')
  ALTER TABLE dbo.StudentFees ADD CONSTRAINT DF_StudentFees_Currency DEFAULT 'SLE' FOR Currency;

UPDATE f SET Amount = CASE WHEN f.ProgrammeLevel = 'MSc' AND f.FeeType = 'Tuition' THEN 25000
                           WHEN f.ProgrammeLevel = 'MSc' AND f.FeeType = 'Registration' THEN 500
                           ELSE 20000 END,
             Currency = 'SLE',
             Description = 'Fictional sample fee in new leones (SLE); replace with your institution''s approved amount.'
FROM dbo.StudentFees f
JOIN dbo.AcademicYears y ON y.AcademicYearID = f.AcademicYearID
WHERE y.YearCode = '2026/2027' AND f.Currency = 'GBP' AND f.Description IS NULL
  AND ((f.ProgrammeLevel = 'MSc' AND f.FeeType = 'Tuition' AND f.Amount = 9500)
    OR (f.ProgrammeLevel = 'MSc' AND f.FeeType = 'Registration' AND f.Amount = 150)
    OR (f.ProgrammeLevel = 'BSc' AND f.FeeType = 'Tuition' AND f.Amount = 9250))
  AND NOT EXISTS (SELECT 1 FROM dbo.FeePayments p WHERE p.FeeID = f.FeeID);

COMMIT TRANSACTION;
