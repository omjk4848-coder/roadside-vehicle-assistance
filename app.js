const API = "/api";
let token = localStorage.getItem("ra_token") || "";
let currentUser = JSON.parse(localStorage.getItem("ra_user") || "null");
let serviceCache = [];
let mechanicsCache = [];
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const money = n => `₹${Number(n).toLocaleString("en-IN")}`;
function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
async function api(path, options={}) {
  const headers={"Content-Type":"application/json",...(options.headers||{})};
  if(token) headers.Authorization=`Bearer ${token}`;
  const response=await fetch(API+path,{...options,headers});
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||"Something went wrong.");
  return data;
}
function setSession(data){token=data.token;currentUser=data.user;localStorage.setItem("ra_token",token);localStorage.setItem("ra_user",JSON.stringify(currentUser));}
function clearSession(){token="";currentUser=null;localStorage.removeItem("ra_token");localStorage.removeItem("ra_user");}
function openModal(id){$("#"+id).classList.add("open")}
function closeModals(){$$(".modal-backdrop").forEach(m=>m.classList.remove("open"))}
$$("[data-close]").forEach(b=>b.addEventListener("click",closeModals));
$$(".modal-backdrop").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)closeModals()}));
$("#menuBtn").addEventListener("click",()=> $("nav").classList.toggle("open"));

function authMode(mode){
  const register=mode==="register";
  $("#authTitle").textContent=register?"Create your account":"Welcome back";
  $("#authSub").textContent=register?"A little preparation goes a long way.":"Log in to manage your assistance requests.";
  $("#registerFields").style.display=register?"grid":"none";
  $("#registerFields").querySelectorAll("input").forEach(i=>i.required=register);
  $("#authSubmit").textContent=register?"Create account →":"Log in →";
  $("#switchText").textContent=register?"Already have an account?":"New to Roadside Assist?";
  $("#switchAuth").textContent=register?"Log in":"Create account";
  $("#authForm").dataset.mode=mode;$("#authMessage").textContent="";
}
$("#loginOpen").addEventListener("click",()=>{authMode("login");openModal("authModal")});
$("#signupOpen").addEventListener("click",()=>{authMode("register");openModal("authModal")});
$("#switchAuth").addEventListener("click",()=>authMode($("#authForm").dataset.mode==="register"?"login":"register"));
$("#authForm").addEventListener("submit",async e=>{
  e.preventDefault();const form=new FormData(e.currentTarget),payload=Object.fromEntries(form.entries());
  const mode=e.currentTarget.dataset.mode;$("#authSubmit").disabled=true;$("#authMessage").textContent="Please wait…";
  try{const data=await api(`/auth/${mode}`,{method:"POST",body:JSON.stringify(payload)});setSession(data);closeModals();toast(`Welcome, ${data.user.name.split(" ")[0]}!`);renderNav();if(location.hash==="#dashboard")renderDashboard();}
  catch(err){$("#authMessage").textContent=err.message;}
  finally{$("#authSubmit").disabled=false;}
});
function renderNav(){
  const actions=$(".nav-actions");
  if(currentUser){actions.innerHTML=`<button class="btn btn-ghost" id="dashboardNav">My bookings</button><button class="btn btn-primary" id="logoutBtn">Log out</button><button class="menu-btn" id="menuBtn">☰</button>`;
    $("#dashboardNav").onclick=()=>showDashboard();$("#logoutBtn").onclick=()=>{clearSession();location.hash="";location.reload();};
  }else{
    actions.innerHTML=`<button class="btn btn-ghost" id="loginOpen">Log in</button><button class="btn btn-primary" id="signupOpen">Get assistance <span>↗</span></button><button class="menu-btn" id="menuBtn">☰</button>`;
    $("#loginOpen").onclick=()=>{authMode("login");openModal("authModal")};$("#signupOpen").onclick=()=>{authMode("register");openModal("authModal")};
  }
}
async function loadData(){
  try{
    serviceCache=await api("/services");
    mechanicsCache=await api("/mechanics");
    $("#serviceSelect").innerHTML=serviceCache.map(s=>`<option value="${s.name}">${s.name} — from ${money(s.estimatedCost)}</option>`).join("");
    $("#mechanicSelect").innerHTML='<option value="">Let us assign one</option>'+mechanicsCache.map(m=>`<option value="${m.id}">${m.name} · ${m.area} · ★ ${m.rating}</option>`).join("");
    $("#mechanicGrid").innerHTML=mechanicsCache.map(m=>`<article class="mechanic-card"><div class="mechanic-avatar">${m.name.split(" ").map(x=>x[0]).slice(0,2).join("")}</div><h3>${escapeHtml(m.name)}</h3><p>${escapeHtml(m.specialty)}</p><div class="mechanic-meta"><span>⌖ ${escapeHtml(m.area)}</span><b>★ ${m.rating}</b></div></article>`).join("");
    updateEstimate();
  }catch(e){$("#mechanicGrid").innerHTML='<p class="empty">Could not load partner details. Please refresh the page.</p>';}
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function updateEstimate(){const s=serviceCache.find(x=>x.name===$("#serviceSelect").value);$("#estimateValue").textContent=money(s?.estimatedCost||250);}
$("#serviceSelect").addEventListener("change",updateEstimate);
function startBooking(service){
  if(!currentUser){authMode("register");openModal("authModal");toast("Create an account to submit a request.");return;}
  if(service)$("#serviceSelect").value=service;
  updateEstimate();$("#bookingMessage").textContent="";
  const date=new Date(Date.now()-new Date().getTimezoneOffset()*60000);date.setMinutes(date.getMinutes()+60);
  $("#preferredTime").min=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
  $("#preferredTime").value=date.toISOString().slice(0,16);
  openModal("bookingModal");
}
["heroBook","ctaBook"].forEach(id=>$("#"+id).addEventListener("click",()=>startBooking()));
$$(".service-select").forEach(b=>b.addEventListener("click",()=>startBooking(b.dataset.service)));
$("#bookingForm").addEventListener("submit",async e=>{
  e.preventDefault();const payload=Object.fromEntries(new FormData(e.currentTarget).entries());
  payload.mechanicId=payload.mechanicId?Number(payload.mechanicId):null;
  $("#bookingMessage").textContent="Submitting your request…";
  try{const data=await api("/bookings",{method:"POST",body:JSON.stringify(payload)});closeModals();toast(`Request #${data.booking.id} submitted successfully.`);showDashboard();}
  catch(err){$("#bookingMessage").textContent=err.message;}
});
function showDashboard(){
  if(!currentUser){authMode("login");openModal("authModal");return;}
  location.hash="dashboard";renderDashboard();
}
async function renderDashboard(){
  document.querySelector("main").innerHTML=`<section class="dashboard"><div class="dashboard-top"><div><div class="eyebrow">YOUR ROADSIDE ASSISTANT</div><h1>My bookings</h1><p class="modal-sub">Welcome back, ${escapeHtml(currentUser.name)}. Here’s your assistance activity.</p></div><button class="btn btn-primary" id="newRequest">+ New request</button></div><div class="booking-list" id="bookingList"><div class="empty">Loading your bookings…</div></div><p style="margin-top:25px"><button class="small-btn" id="backHome">← Back to home</button></p></section>`;
  $("#newRequest").onclick=()=>startBooking();$("#backHome").onclick=()=>{location.hash="";location.reload()};
  try{
    const rows=await api("/bookings");const list=$("#bookingList");
    if(!rows.length){list.innerHTML='<div class="empty">No bookings yet. Your next request will appear here.</div>';return;}
    list.innerHTML=rows.map(b=>`<article class="booking-item"><div><h3>#${b.id} · ${escapeHtml(b.service)}</h3><p>${escapeHtml(b.vehicle_type)} · ${escapeHtml(b.vehicle_model)}</p><p>⌖ ${escapeHtml(b.location)}</p><p>Preferred: ${escapeHtml(new Date(b.preferred_time).toLocaleString())}</p><p>Mechanic: ${escapeHtml(b.mechanic_name||"To be assigned")} · Estimate: ${money(b.estimated_cost)}</p>${b.description?`<p>Note: ${escapeHtml(b.description)}</p>`:""}</div><div class="booking-actions"><span class="status ${b.status.toLowerCase().replaceAll(" ","-")}">${escapeHtml(b.status)}</span>${!["Completed","Cancelled"].includes(b.status)?`<button class="small-btn" data-cancel="${b.id}">Cancel request</button>`:""}</div></article>`).join("");
    $$("[data-cancel]").forEach(btn=>btn.onclick=async()=>{if(!confirm("Cancel this assistance request?"))return;try{await api(`/bookings/${btn.dataset.cancel}/cancel`,{method:"PATCH"});toast("Booking cancelled.");renderDashboard();}catch(e){toast(e.message)}});
  }catch(e){$("#bookingList").innerHTML=`<div class="empty">${escapeHtml(e.message)}</div>`;}
}
if(location.hash==="#dashboard"&&currentUser)renderDashboard();
renderNav();loadData();
