const token = localStorage.getItem('sms_token');
if (!token) location.replace('/index.html');
const page = document.body.dataset.page;
const feeIcon = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>';
const navItems = [
  ['dashboard','Dashboard','▦'],['students','Students','♙'],['courses','Courses','▤'],
  ['grades','Grades','◈'],['attendance','Attendance','◷'],['library','Library','▥'],['fees','Fees',feeIcon],
];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money = (value, currency = 'SLE') => `${currency === 'SLE' ? 'Le' : esc(currency)} ${Number(value || 0).toLocaleString('en-SL',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const dateText = value => value ? new Date(value).toLocaleDateString('en-GB') : '—';
const user = JSON.parse(localStorage.getItem('sms_user') || '{}');
let meta = { departments: [], lecturers: [], years: [] };
const currentYear = () => meta.years.find(year => year.IsCurrent)?.YearCode || meta.years[0]?.YearCode || '';
const q = value => encodeURIComponent(value ?? '');
async function api(endpoint, options = {}) {
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers: { ...(options.body ? {'Content-Type':'application/json'} : {}), Authorization: `Bearer ${token}`, ...options.headers },
  });
  if (response.status === 401) {
    localStorage.removeItem('sms_token'); localStorage.removeItem('sms_user');
    location.replace('/index.html'); throw new Error('Session expired');
  }
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
  return data;
}
const post = (endpoint, body) => api(endpoint, { method:'POST', body: JSON.stringify(body) });
const put = (endpoint, body) => api(endpoint, { method:'PUT', body: JSON.stringify(body) });
const patch = (endpoint, body) => api(endpoint, { method:'PATCH', body: JSON.stringify(body) });
function toast(message, error = false) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div'); el.className = `toast${error ? ' error' : ''}`;
  el.setAttribute('role','status'); el.textContent = message; document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}
function handle(promise) { Promise.resolve(promise).catch(error => toast(error.message, true)); }
function setContent(html) { document.getElementById('content').innerHTML = html; }
function intro(title, description, actions = '') {
  return `<div class="page-intro"><div><h2>${title}</h2><p>${description}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}
function empty(message) { return `<div class="empty">${esc(message)}</div>`; }
function badge(text) {
  const tone = { Active:'success',Present:'success',Returned:'success',Graduated:'purple',
    Late:'warn',Merit:'warn',Pass:'warn',Absent:'danger',Suspended:'danger',Withdrawn:'danger',Fail:'danger' }[text] || '';
  return `<span class="badge ${tone}">${esc(text)}</span>`;
}
function dialog(title, content, onSubmit) {
  const backdrop = document.createElement('div'); backdrop.className='dialog-backdrop';
  backdrop.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="dialog-head"><h2>${esc(title)}</h2><button class="icon-button" type="button" aria-label="Close">×</button></div><form>${content}<div class="form-actions"><button type="button" class="button cancel">${onSubmit?'Cancel':'Close'}</button>${onSubmit?'<button type="submit" class="button primary">Save</button>':''}</div></form></div>`;
  const close = () => backdrop.remove();
  backdrop.querySelector('.icon-button').onclick = close;
  backdrop.querySelector('.cancel').onclick = close;
  backdrop.addEventListener('click', event => { if (event.target === backdrop) close(); });
  if (onSubmit) backdrop.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const button = backdrop.querySelector('[type=submit]'); button.disabled = true;
    handle(Promise.resolve(onSubmit(new FormData(event.currentTarget))).then(close).finally(() => { button.disabled = false; }));
  });
  document.body.appendChild(backdrop); backdrop.querySelector('input,select,textarea')?.focus();
  return backdrop;
}
function options(items, idKey, label, selected) {
  return items.map(item => `<option value="${esc(item[idKey])}" ${String(item[idKey])===String(selected)?'selected':''}>${esc(label(item))}</option>`).join('');
}
function mountShell() {
  document.getElementById('app').innerHTML = `<div class="app-shell"><aside class="sidebar" id="sidebar"><div class="brand"><span class="brand-mark">S</span><div><strong>SMS Portal</strong><small>Academic records</small></div></div><nav class="nav" aria-label="Main navigation">${navItems.map(([key,label,icon]) => `<a href="/${key}.html" class="${key===page?'active':''}"><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</a>`).join('')}</nav><div class="sidebar-foot"><strong>${esc(user.fullName || user.username || 'User')}</strong>${esc(user.role || '')}<br><button id="logout" type="button">Sign out</button></div></aside><div class="main"><header class="topbar"><button class="menu-button" id="menu" aria-label="Open navigation">☰</button><h1>${esc(navItems.find(item=>item[0]===page)?.[1] || 'SMS Portal')}</h1><span class="context" id="yearLabel"></span></header><main class="content" id="content"></main></div></div>`;
  document.getElementById('menu').onclick = () => document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('logout').onclick = () => handle(api('/auth/logout',{method:'POST'}).finally(() => {
    localStorage.removeItem('sms_token'); localStorage.removeItem('sms_user'); location.replace('/index.html');
  }));
}

async function dashboard() {
  setContent(intro('Academic overview','Live activity across the student management system.') +
    `<div class="stats">${['Students','Active courses','Enrolments','Students at risk'].map((label,i)=>`<div class="card stat"><strong id="stat${i}">—</strong><span>${label}</span></div>`).join('')}</div><div class="section-grid"><section class="card"><div class="card-head"><h3>Enrolments by department</h3></div><div class="card-body chart-box"><canvas id="enrolmentChart" aria-label="Enrolments by department" role="img"></canvas></div></section><section class="card"><div class="card-head"><h3>Grade distribution</h3></div><div class="card-body chart-box"><canvas id="gradeChart" aria-label="Grade distribution" role="img"></canvas></div></section></div><section class="card" style="margin-top:18px"><div class="card-head"><h3>Recent enrolments</h3><a class="button small" href="/courses.html">View courses</a></div><div id="recent"></div></section>`);
  const [stats, departments, grades, recent] = await Promise.all([
    api('/students/stats'), api(`/enrolments/by-department?year=${q(currentYear())}`),
    api('/grades/distribution'), api('/enrolments?limit=8'),
  ]);
  [stats.totalStudents,stats.activeCourses,stats.totalEnrolments,stats.atRiskCount].forEach((v,i)=>document.getElementById(`stat${i}`).textContent=v);
  if (window.Chart) {
    new Chart(document.getElementById('enrolmentChart'), { type:'bar', data:{ labels:departments.map(x=>x.DeptCode),datasets:[{data:departments.map(x=>x.Count),backgroundColor:'#1e5fa8',borderRadius:5}]},options:{maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0}}}} });
    new Chart(document.getElementById('gradeChart'), { type:'doughnut',data:{labels:grades.map(x=>x.GradeBand),datasets:[{data:grades.map(x=>x.Count),backgroundColor:['#24744b','#1e5fa8','#eaa15b','#ae3338']}]},options:{maintainAspectRatio:false,plugins:{legend:{position:'bottom'}}} });
  }
  document.getElementById('recent').innerHTML = recent.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Course</th><th>Date</th><th>Status</th></tr></thead><tbody>${recent.map(r=>`<tr><td>${esc(r.StudentName)}</td><td>${esc(r.CourseCode)}</td><td>${dateText(r.EnrolmentDate)}</td><td>${badge(r.Status)}</td></tr>`).join('')}</tbody></table></div>` : empty('No enrolments yet. Add one from Courses.');
}

let studentPage = 1;
async function students() {
  setContent(intro('Students','Search records, update details, and view course results.',`<button class="button primary" id="addStudent">+ Add student</button><button class="button" id="exportStudents">Export CSV</button>`) +
    `<div class="filter-bar"><label>Search<input id="studentSearch" type="search" placeholder="Name, email or student number"></label><label>Department<select id="studentDept"><option value="">All departments</option>${options(meta.departments,'DepartmentID',d=>d.DeptName)}</select></label><label>Programme<select id="studentLevel"><option value="">All programmes</option>${['BSc','MSc','PhD','Foundation'].map(x=>`<option>${x}</option>`).join('')}</select></label><label>Status<select id="studentStatus"><option value="Active">Active</option>${['All','Suspended','Graduated','Withdrawn'].map(x=>`<option value="${x==='All'?'':x}">${x}</option>`).join('')}</select></label></div><section class="card"><div class="card-head"><h3>Student records</h3><span class="muted" id="studentCount"></span></div><div id="studentTable">${empty('Loading students…')}</div><div class="pager" id="studentPager"></div></section>`);
  document.getElementById('addStudent').onclick = () => handle(openStudent());
  document.getElementById('exportStudents').onclick = () => handle(exportStudents());
  const reload = () => { studentPage=1; handle(loadStudents()); };
  let timer;
  document.getElementById('studentSearch').oninput = () => { clearTimeout(timer); timer=setTimeout(reload,300); };
  for (const key of ['studentDept','studentLevel','studentStatus']) document.getElementById(key).onchange=reload;
  await loadStudents();
}
async function loadStudents() {
  const params = new URLSearchParams({ page:studentPage,limit:15,search:document.getElementById('studentSearch').value,
    departmentId:document.getElementById('studentDept').value,level:document.getElementById('studentLevel').value,
    status:document.getElementById('studentStatus').value });
  const data = await api(`/students?${params}`);
  document.getElementById('studentCount').textContent = `${data.total} total`;
  document.getElementById('studentTable').innerHTML = data.students.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student #</th><th>Name</th><th>Programme</th><th>Department</th><th>Status</th><th>Actions</th></tr></thead><tbody>${data.students.map(s=>`<tr><td><code>${esc(s.StudentNumber)}</code></td><td><strong>${esc(s.FirstName)} ${esc(s.LastName)}</strong><br><span class="muted">${esc(s.Email)}</span></td><td>${badge(s.ProgrammeLevel)}</td><td>${esc(s.DeptCode)}</td><td>${badge(s.Status)}</td><td class="cell-actions"><button class="button small edit" data-id="${s.StudentID}">Edit</button><button class="button small transcript" data-id="${s.StudentID}">Transcript</button><button class="button small status" data-id="${s.StudentID}" data-status="${esc(s.Status)}">Status</button></td></tr>`).join('')}</tbody></table></div>` : empty('No students match these filters.');
  document.querySelectorAll('.edit').forEach(b=>b.onclick=()=>handle(openStudent(Number(b.dataset.id))));
  document.querySelectorAll('.transcript').forEach(b=>b.onclick=()=>handle(showTranscript(Number(b.dataset.id))));
  document.querySelectorAll('.status').forEach(b=>b.onclick=()=>handle(changeStatus(Number(b.dataset.id),b.dataset.status)));
  const pager=document.getElementById('studentPager');
  pager.innerHTML=`<button class="button small" id="prev" ${data.page<=1?'disabled':''}>Previous</button><span>Page ${data.page} of ${Math.max(1,data.pages)}</span><button class="button small" id="next" ${data.page>=data.pages?'disabled':''}>Next</button>`;
  pager.querySelector('#prev').onclick=()=>{studentPage--;handle(loadStudents());};
  pager.querySelector('#next').onclick=()=>{studentPage++;handle(loadStudents());};
}
async function openStudent(id) {
  const s=id ? await api(`/students/${id}`) : {};
  const fields=[['StudentNumber','Student number','text',true],['FirstName','First name','text',true],['LastName','Last name','text',true],['DateOfBirth','Date of birth','date',true],['Gender','Gender','gender',true],['Email','Email','email',true],['Phone','Phone','tel',false],['DepartmentID','Department','department',true],['ProgrammeLevel','Programme','programme',true],['EnrolmentYear','Enrolment year','number',true],['Address','Address','text',false]];
  const content=`<div class="form-grid">${fields.map(([key,label,type,required])=>`<label class="${key==='Address'?'wide':''}">${label}${type==='gender'?`<select name="${key}"><option value="M" ${s[key]==='M'?'selected':''}>Male</option><option value="F" ${s[key]==='F'?'selected':''}>Female</option><option value="O" ${s[key]==='O'?'selected':''}>Other / prefer not to say</option></select>`:type==='department'?`<select name="${key}" required><option value="">Select department</option>${options(meta.departments,'DepartmentID',d=>d.DeptName,s[key])}</select>`:type==='programme'?`<select name="${key}">${['BSc','MSc','PhD','Foundation'].map(x=>`<option ${s[key]===x?'selected':''}>${x}</option>`).join('')}</select>`:`<input name="${key}" type="${type}" value="${esc(type==='date' ? s[key]?.slice(0,10) : s[key] ?? (key==='EnrolmentYear'?new Date().getFullYear():''))}" ${required?'required':''}>`}</label>`).join('')}</div>`;
  dialog(id?'Edit student':'Add student',content,async form=>{
    const payload=Object.fromEntries(form);payload.DepartmentID=Number(payload.DepartmentID);payload.EnrolmentYear=Number(payload.EnrolmentYear);
    if(id) await put(`/students/${id}`,payload); else await post('/students',payload);
    toast(id?'Student updated':'Student added');await loadStudents();
  });
}
async function changeStatus(id,current) {
  const choices=['Active','Suspended','Graduated','Withdrawn'];
  dialog('Change student status',`<label>Status<select name="status">${choices.map(x=>`<option ${x===current?'selected':''}>${x}</option>`).join('')}</select></label>`,async form=>{
    await patch(`/students/${id}/status`,{status:form.get('status')});toast('Status updated');await loadStudents();
  });
}
async function showTranscript(id) {
  const data=await api(`/students/${id}/transcript`);
  dialog(`Transcript: ${data.student.StudentNumber}`,`<div class="stack">${data.courses.length?data.courses.map(c=>`<div class="list-line"><span><strong>${esc(c.CourseCode)}</strong> ${esc(c.CourseName)}<br><small>${esc(c.AcademicYear)}</small></span><strong>${c.FinalMark==null?'Pending':`${Number(c.FinalMark).toFixed(1)}%`}</strong></div>`).join(''):empty('No course results yet.')}</div>`,null);
}
async function exportStudents() {
  const data=await api('/students?limit=100&page=1&status=');
  const all=[...data.students];
  for(let page=2;page<=data.pages;page++)all.push(...(await api(`/students?limit=100&page=${page}&status=`)).students);
  const columns=['StudentNumber','FirstName','LastName','Email','ProgrammeLevel','DeptCode','Status'];
  const csv=[columns.join(','),...all.map(row=>columns.map(key=>`"${String(row[key]??'').replaceAll('"','""')}"`).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  const link=document.createElement('a');link.href=url;link.download='students.csv';link.click();URL.revokeObjectURL(url);
  toast(`${all.length} students exported`);
}

async function courses() {
  setContent(intro('Courses','View capacity, add modules, and enrol students.',`<button class="button primary" id="addCourse">+ Add course</button>`) + `<div class="course-grid" id="courseGrid">${empty('Loading courses…')}</div>`);
  document.getElementById('addCourse').onclick=()=>openCourse();
  await loadCourses();
}
async function loadCourses() {
  const data=await api('/courses');
  document.getElementById('courseGrid').innerHTML=data.length?data.map(c=>`<article class="card course-card"><span class="badge">${esc(c.CourseCode)}</span> <span class="badge purple">Level ${esc(c.Level)}</span><h3>${esc(c.CourseName)}</h3><p>${esc([c.LecturerTitle,c.LecturerName].filter(Boolean).join(' '))} · Semester ${c.Semester} · ${c.Credits} credits</p><div class="course-bottom"><div><strong>${c.EnrolledCount}</strong><small class="muted"> / ${c.MaxStudents} enrolled</small><div class="progress"><span style="width:${Math.min(100,Math.round(c.EnrolledCount/c.MaxStudents*100))}%"></span></div></div><div class="actions"><button class="button small enrol" data-id="${c.CourseID}" data-semester="${c.Semester}" data-name="${esc(c.CourseName)}">Enrol</button><button class="button small edit-course" data-id="${c.CourseID}">Edit</button></div></div></article>`).join(''):empty('No active courses yet. Add the first course.');
  document.querySelectorAll('.enrol').forEach(button=>button.onclick=()=>enrolStudent(button));
  document.querySelectorAll('.edit-course').forEach(button=>button.onclick=()=>openCourse(data.find(c=>c.CourseID===Number(button.dataset.id))));
}
function openCourse(course={}) {
  const fields=`<div class="form-grid"><label>Course code<input name="CourseCode" maxlength="10" required value="${esc(course.CourseCode)}"></label><label>Course name<input name="CourseName" maxlength="200" required value="${esc(course.CourseName)}"></label><label>Department<select name="DepartmentID" required><option value="">Select department</option>${options(meta.departments,'DepartmentID',d=>d.DeptName,course.DepartmentID)}</select></label><label>Lecturer<select name="LecturerID" required><option value="">Select lecturer</option>${options(meta.lecturers,'LecturerID',l=>[l.Title,l.FirstName,l.LastName].filter(Boolean).join(' '),course.LecturerID)}</select></label><label>Credits<select name="Credits">${[15,30,60].map(x=>`<option ${x===course.Credits?'selected':''}>${x}</option>`).join('')}</select></label><label>Level<input name="Level" type="number" min="4" max="8" required value="${course.Level??7}"></label><label>Semester<select name="Semester"><option ${course.Semester===1?'selected':''}>1</option><option ${course.Semester===2?'selected':''}>2</option></select></label><label>Maximum students<input name="MaxStudents" type="number" min="1" required value="${course.MaxStudents??30}"></label><label class="wide">Description<textarea name="Description" rows="3">${esc(course.Description)}</textarea></label></div>`;
  dialog(course.CourseID?'Edit course':'Add course',fields,async form=>{
    const payload=Object.fromEntries(form);
    for(const key of ['DepartmentID','LecturerID','Credits','Level','Semester','MaxStudents'])payload[key]=Number(payload[key]);
    if(course.CourseID)await put(`/courses/${course.CourseID}`,payload);else await post('/courses',payload);
    toast(course.CourseID?'Course updated':'Course added');await loadCourses();
  });
}
function enrolStudent(button) {
  dialog(`Enrol in ${button.dataset.name}`,`<div class="form-grid"><label>Student number<input name="studentNumber" placeholder="STU-2026-001" required></label><label>Academic year<select name="academicYear">${options(meta.years,'YearCode',y=>y.YearCode,currentYear())}</select></label><label>Semester<select name="semester"><option ${button.dataset.semester==='1'?'selected':''}>1</option><option ${button.dataset.semester==='2'?'selected':''}>2</option></select></label></div>`,async form=>{
    await post('/enrolments',{studentNumber:form.get('studentNumber'),courseId:Number(button.dataset.id),academicYear:form.get('academicYear'),semester:Number(form.get('semester'))});
    toast('Student enrolled');await loadCourses();
  });
}

async function grades() {
  const courseList=await api('/courses');
  setContent(intro('Grades','Record marks against each course assessment.') + `<div class="filter-bar two"><label>Course<select id="gradeCourse"><option value="">Select course</option>${options(courseList,'CourseID',c=>`${c.CourseCode} · ${c.CourseName}`)}</select></label><label>Assessment<select id="gradeAssessment"><option value="">Select assessment</option></select></label></div><section class="card"><div class="card-head"><h3 id="gradeTitle">Grade sheet</h3></div><div id="gradeSheet">${empty('Choose a course and assessment to begin.')}</div></section>`);
  document.getElementById('gradeCourse').onchange=()=>handle(loadAssessments());
  document.getElementById('gradeAssessment').onchange=()=>handle(loadGradeSheet());
}
async function loadAssessments() {
  const courseId=document.getElementById('gradeCourse').value;
  const select=document.getElementById('gradeAssessment');
  select.innerHTML='<option value="">Select assessment</option>';
  document.getElementById('gradeSheet').innerHTML=empty('Choose an assessment to load the grade sheet.');
  if(!courseId)return;
  const data=await api(`/grades/assessments/${q(courseId)}`);
  select.innerHTML+=options(data,'AssessmentID',a=>`${a.AssessmentName} (${a.Weighting}%)`);
}
async function loadGradeSheet() {
  const courseId=document.getElementById('gradeCourse').value;
  const assessmentId=document.getElementById('gradeAssessment').value;
  if(!courseId||!assessmentId)return;
  const data=await api(`/grades?courseId=${q(courseId)}&assessmentId=${q(assessmentId)}`);
  document.getElementById('gradeTitle').textContent=data.AssessmentName;
  document.getElementById('gradeSheet').innerHTML=data.students.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Student #</th><th>Mark / ${data.MaxMarks}</th><th>Grade band</th><th></th></tr></thead><tbody>${data.students.map(s=>`<tr><td>${esc(s.FirstName)} ${esc(s.LastName)}</td><td><code>${esc(s.StudentNumber)}</code></td><td><input class="mark-input" type="number" min="0" max="${data.MaxMarks}" step="0.01" style="width:100px" value="${s.MarksObtained??''}" data-id="${s.EnrolmentID}"></td><td class="mark-band">${s.GradeBand?badge(s.GradeBand):'—'}</td><td><button class="button small primary save-mark" data-id="${s.EnrolmentID}">Save</button></td></tr>`).join('')}</tbody></table></div><div class="form-actions" style="padding:0 17px 17px"><button class="button primary" id="saveAllMarks">Save all marks</button></div>`:empty('No active students are enrolled in this course.');
  document.querySelectorAll('.mark-input').forEach(input=>input.oninput=()=>{
    const value=Number(input.value); const band=input.value===''?'':value/data.MaxMarks*100>=70?'Distinction':value/data.MaxMarks*100>=60?'Merit':value/data.MaxMarks*100>=50?'Pass':'Fail';
    input.closest('tr').querySelector('.mark-band').innerHTML=band?badge(band):'—';
  });
  document.querySelectorAll('.save-mark').forEach(button=>button.onclick=()=>handle(saveMark(button.dataset.id,assessmentId,data.MaxMarks)));
  document.getElementById('saveAllMarks')?.addEventListener('click',()=>handle((async()=>{
    let saved=0;for(const input of document.querySelectorAll('.mark-input'))if(input.value!==''){await saveMark(input.dataset.id,assessmentId,data.MaxMarks,false);saved++;}
    toast(`${saved} grades saved`);
  })()));
}
async function saveMark(enrolmentId,assessmentId,maxMarks,notify=true) {
  const input=document.querySelector(`.mark-input[data-id="${enrolmentId}"]`);
  const marks=Number(input.value);
  if(input.value===''||!Number.isFinite(marks)||marks<0||marks>maxMarks)throw new Error(`Enter a mark from 0 to ${maxMarks}`);
  await post('/grades',{enrolmentId:Number(enrolmentId),assessmentId:Number(assessmentId),marksObtained:marks});
  if(notify)toast('Grade saved');
}

async function attendance() {
  const courseList=await api('/courses');
  const today=new Date().toLocaleDateString('en-CA');
  setContent(intro('Attendance','Mark students for a scheduled class session.') + `<div class="filter-bar two"><label>Course<select id="attCourse"><option value="">Select course</option>${options(courseList,'CourseID',c=>`${c.CourseCode} · ${c.CourseName}`)}</select></label><label>Session date<input id="attDate" type="date" value="${today}"></label></div><section class="card"><div class="card-head"><h3>Attendance sheet</h3></div><div id="attSheet">${empty('Choose a course and date to begin.')}</div></section>`);
  for(const key of ['attCourse','attDate'])document.getElementById(key).onchange=()=>handle(loadAttendance());
}
async function loadAttendance() {
  const courseId=document.getElementById('attCourse').value,sessionDate=document.getElementById('attDate').value;
  if(!courseId||!sessionDate)return;
  let data;
  try{data=await api(`/attendance?courseId=${q(courseId)}&date=${q(sessionDate)}`);}catch(error){
    document.getElementById('attSheet').innerHTML=empty(error.message);return;
  }
  const existing=new Map(data.existing.map(r=>[r.StudentID,r]));
  document.getElementById('attSheet').innerHTML=data.students.length?`<div class="card-body"><div class="actions"><button class="button small mark-all" data-status="Present">Mark all present</button><button class="button small mark-all" data-status="Absent">Mark all absent</button></div></div><div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Number</th><th>Status</th><th>Notes</th></tr></thead><tbody>${data.students.map(s=>`<tr data-student="${s.StudentID}"><td>${esc(s.FirstName)} ${esc(s.LastName)}</td><td><code>${esc(s.StudentNumber)}</code></td><td><select class="att-status">${['Present','Late','Absent','Excused'].map(x=>`<option ${existing.get(s.StudentID)?.Status===x?'selected':''}>${x}</option>`).join('')}</select></td><td><input class="att-notes" value="${esc(existing.get(s.StudentID)?.Notes)}" placeholder="Optional note" maxlength="300"></td></tr>`).join('')}</tbody></table></div><div class="form-actions" style="padding:0 17px 17px"><button class="button primary" id="saveAttendance">Save attendance</button></div>`:empty('No active students are enrolled for this session.');
  document.querySelectorAll('.mark-all').forEach(b=>b.onclick=()=>document.querySelectorAll('.att-status').forEach(select=>select.value=b.dataset.status));
  document.getElementById('saveAttendance')?.addEventListener('click',()=>handle((async()=>{
    const records=[...document.querySelectorAll('tr[data-student]')].map(row=>({studentId:Number(row.dataset.student),timetableId:data.timetableId,sessionDate,status:row.querySelector('.att-status').value,notes:row.querySelector('.att-notes').value}));
    await post('/attendance/bulk',{records});toast(`Attendance saved for ${records.length} students`);
  })()));
}

async function library() {
  setContent(intro('Library','Search the catalogue, issue loans, and process overdue returns.',`<button class="button" id="overdueButton">View overdue loans</button>`) + `<div class="filter-bar two"><label>Search books<input id="bookSearch" type="search" placeholder="Title, author or ISBN"></label><label>Category<select id="bookCategory"><option value="">All categories</option><option>Computing</option><option>Science</option><option>Business</option></select></label></div><section class="card"><div class="card-head"><h3 id="libraryTitle">Book catalogue</h3></div><div id="libraryTable">${empty('Loading books…')}</div></section>`);
  let timer;
  document.getElementById('bookSearch').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>handle(loadBooks()),300);};
  document.getElementById('bookCategory').onchange=()=>handle(loadBooks());
  document.getElementById('overdueButton').onclick=()=>handle(loadOverdue());
  await loadBooks();
}
async function loadBooks() {
  const search=document.getElementById('bookSearch').value,category=document.getElementById('bookCategory').value;
  const books=await api(`/library/books?search=${q(search)}&category=${q(category)}`);
  document.getElementById('libraryTitle').textContent='Book catalogue';
  document.getElementById('libraryTable').innerHTML=books.length?`<div class="table-wrap"><table class="table"><thead><tr><th>ISBN</th><th>Title</th><th>Author</th><th>Available</th><th>Location</th><th></th></tr></thead><tbody>${books.map(b=>`<tr><td><code>${esc(b.ISBN)}</code></td><td><strong>${esc(b.Title)}</strong><br><small class="muted">${esc(b.Publisher)} ${esc(b.PublishedYear)}</small></td><td>${esc(b.Author)}</td><td>${badge(`${b.AvailableCopies} / ${b.TotalCopies}`)}</td><td>${esc(b.Location||'—')}</td><td><button class="button small primary issue" data-id="${b.BookID}" data-title="${esc(b.Title)}" ${b.AvailableCopies<1?'disabled':''}>Issue loan</button></td></tr>`).join('')}</tbody></table></div>`:empty('No books match your search.');
  document.querySelectorAll('.issue').forEach(button=>button.onclick=()=>issueLoan(button));
}
function issueLoan(button) {
  const due=new Date();due.setDate(due.getDate()+14);
  dialog(`Issue ${button.dataset.title}`,`<div class="form-grid"><label>Student number<input name="studentNumber" required placeholder="STU-2026-001"></label><label>Due date<input name="dueDate" type="date" required value="${due.toISOString().slice(0,10)}"></label></div>`,async form=>{
    await post('/library/loans',{bookId:Number(button.dataset.id),studentNumber:form.get('studentNumber'),dueDate:form.get('dueDate')});
    toast('Loan issued');await loadBooks();
  });
}
async function loadOverdue() {
  const loans=await api('/library/overdue');
  document.getElementById('libraryTitle').textContent='Overdue loans';
  document.getElementById('libraryTable').innerHTML=loans.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Book</th><th>Due</th><th>Days overdue</th><th>Fine</th><th></th></tr></thead><tbody>${loans.map(l=>`<tr><td>${esc(l.StudentName)}<br><code>${esc(l.StudentNumber)}</code></td><td>${esc(l.Title)}</td><td>${dateText(l.DueDate)}</td><td>${l.DaysOverdue}</td><td>${money(l.FineSLE)}</td><td><button class="button small return" data-id="${l.LoanID}">Process return</button></td></tr>`).join('')}</tbody></table></div>`:empty('No overdue loans.');
  document.querySelectorAll('.return').forEach(button=>button.onclick=()=>handle((async()=>{
    await patch(`/library/loans/${button.dataset.id}/return`);toast('Book returned');await loadOverdue();
  })()));
}

async function fees() {
  setContent(intro('Fees','Look up student balances and record payments.') + `<div class="filter-bar two"><label>Search student<input id="feeSearch" type="search" placeholder="Name or student number"></label></div><div id="feeResults">${empty('Enter at least two characters to find a student.')}</div>`);
  let timer;
  document.getElementById('feeSearch').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>handle(loadFees()),300);};
}
async function loadFees() {
  const search=document.getElementById('feeSearch').value.trim();
  if(search.length<2){document.getElementById('feeResults').innerHTML=empty('Enter at least two characters to find a student.');return;}
  const students=await api(`/fees/student-balance?search=${q(search)}`);
  document.getElementById('feeResults').innerHTML=students.length?students.map(s=>`<section class="card fee-card"><div class="card-head"><h3>${esc(s.StudentName)} <code>${esc(s.StudentNumber)}</code></h3><span class="badge ${s.BalanceOwing>0?'danger':'success'}">${s.BalanceOwing>0?(s.Currency?`${money(s.BalanceOwing,s.Currency)} outstanding`:'Balances shown below'):'Fully paid'}</span></div><div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>Fee type</th><th>Due</th><th>Paid</th><th>Balance</th><th></th></tr></thead><tbody>${s.fees.map(f=>`<tr><td>${esc(f.FeeType)}${f.Description?`<br><small>${esc(f.Description)}</small>`:''}</td><td>${money(f.FeeDue,f.Currency)}</td><td>${money(f.AmountPaid,f.Currency)}</td><td><strong>${money(f.Balance,f.Currency)}</strong></td><td>${f.Balance>0?`<button class="button small primary pay" data-student="${s.StudentID}" data-fee="${f.FeeID}" data-balance="${f.Balance}" data-currency="${esc(f.Currency)}">Record payment</button>`:'Cleared'}</td></tr>`).join('')}</tbody></table></div></div></section>`).join(''):empty('No student fee records match this search.');
  document.querySelectorAll('.pay').forEach(button=>button.onclick=()=>recordPayment(button));
}
function recordPayment(button) {
  const balance=Number(button.dataset.balance);
  dialog('Record payment',`<div class="form-grid"><label>Amount (balance ${money(balance,button.dataset.currency)})<input name="amountPaid" type="number" min="0.01" max="${balance}" step="0.01" required value="${balance.toFixed(2)}"></label><label>Payment method<select name="paymentMethod"><option>BankTransfer</option><option>Card</option><option>Bursary</option><option>Scholarship</option><option>Waiver</option><option>Cash</option></select></label></div>`,async form=>{
    await post('/fees/payments',{studentId:Number(button.dataset.student),feeId:Number(button.dataset.fee),amountPaid:Number(form.get('amountPaid')),paymentMethod:form.get('paymentMethod')});
    toast('Payment recorded');await loadFees();
  });
}

async function boot() {
  mountShell();
  meta=await api('/meta');
  document.getElementById('yearLabel').textContent=currentYear();
  const modules={dashboard,students,courses,grades,attendance,library,fees};
  await modules[page]();
}
handle(boot());
