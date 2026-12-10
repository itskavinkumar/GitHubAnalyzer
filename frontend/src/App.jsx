import axios from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import jsPDF from "jspdf";
import {
LayoutDashboard, Users, GitBranch, Activity, GitPullRequest,
Trophy, Search, Star, GitFork, ExternalLink, LoaderCircle,
AlertCircle, RefreshCw, X, Code2, TrendingUp, UsersRound,
Menu, MapPin, CalendarDays, Building2, Settings, LogOut,
CheckCircle2, Mail, Lock, Palette, Save, FileDown,
UserPlus, 
} from "lucide-react";
import {
Chart as ChartJS, CategoryScale, LinearScale, PointElement,
LineElement, ArcElement, Tooltip, Legend, Filler
} from "chart.js";
import { Line, Doughnut } from "react-chartjs-2";
import "./App.css";
ChartJS.register(
CategoryScale, LinearScale, PointElement, LineElement,
ArcElement, Tooltip, Legend, Filler
);
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8080/api";// Send and receive Spring Security session cookies.
axios.defaults.withCredentials = true;
// Send and receive Spring Security session cookies.
axios.defaults.withCredentials = true;

// Fetch a fresh CSRF token before every state-changing request.
axios.interceptors.request.use(async (config) => {
  const method = (config.method || "get").toLowerCase();

  if (["post", "put", "patch", "delete"].includes(method)) {
    const response = await axios.get(`${API_URL}/auth/csrf-token`);

    config.headers = config.headers || {};
    config.headers["X-XSRF-TOKEN"] = response.data.token;
  }

  return config;
});

const MAX_CANDIDATES = 60;
const navigation = [
{ name: "Overview", icon: LayoutDashboard },
{ name: "Developers", icon: Users },
{ name: "Repositories", icon: GitBranch },
{ name: "Activity", icon: Activity },
{ name: "Compare", icon: GitPullRequest },
{ name: "Leaderboard", icon: Trophy },
{ name: "Settings", icon: Settings }
];
const emptyProfile = {
name: "",
phone: "",
address: "",
city: "",
state: "",
postalCode: "",
country: "",
photo: ""
};
const formatNumber = (value = 0) =>
new Intl.NumberFormat("en", { notation: "compact" }).format(
Number(value) || 0
);
const formatDate = (value) => {
if (!value) return "Unknown date";
const date = new Date(value);
return Number.isNaN(date.getTime())
? "Unknown date"
: date.toLocaleDateString();
};
const getEventDescription = (event) => {
const action = event?.payload?.action;
const descriptions = {
PushEvent: "Pushed code to",
PullRequestEvent: action
? `${action} a pull request in`
: "Worked on a pull request in",
IssuesEvent: action ? `${action} an issue in` : "Updated an issue in",
WatchEvent: "Starred",
ForkEvent: "Forked",
CreateEvent: "Created something in",
DeleteEvent: "Deleted something in",
IssueCommentEvent: "Commented on an issue in",
PullRequestReviewEvent: "Reviewed a pull request in"
};
return descriptions[event?.type] || "Activity in";
};
const calculateDeveloperScore = (profile, repos = [], events = []) => {
const stars = repos.reduce(
(sum, repo) => sum + (Number(repo.stargazers_count) || 0), 0
);
const forks = repos.reduce(
(sum, repo) => sum + (Number(repo.forks_count) || 0), 0
);
const publicRepos = Number(profile?.public_repos) || repos.length;
const followers = Number(profile?.followers) || 0;
const following = Number(profile?.following) || 0;
const repoScore = Math.min(
25,
Math.round(Math.log10(stars + forks + publicRepos + 1) * 8)
);
const communityScore = Math.min(
25,
Math.round(Math.log10(followers + following + 1) * 8)
);
const activityScore = Math.min(
25,
Math.round((events.length / 30) * 25)
);
const collaborationEvents = events.filter((event) =>
[
"PullRequestEvent",
"IssuesEvent",
"IssueCommentEvent",
"PullRequestReviewEvent"
].includes(event.type)
).length;
const collaborationScore = Math.min(
25,
Math.round((collaborationEvents / 15) * 25)
);
return {
total: Math.min(
100,
repoScore + communityScore + activityScore + collaborationScore
),
repoScore,
communityScore,
activityScore,
collaborationScore,
totalStars: stars,
totalForks: forks,
collaborationEvents
};
};
const getCandidateLevel = (score) => {
if (score >= 90) return "Platinum";
if (score >= 75) return "Gold";
if (score >= 50) return "Silver";
return "Bronze";
};
function Avatar({ src, name, size = "large", className = "" }) {
const [failed, setFailed] = useState(false);
const initials = (name || "GH").slice(0, 2).toUpperCase();
if (!src || failed) {
return (
<div className={`avatar avatar-fallback avatar-${size} ${className}`}>
{initials}
</div>
);
}
return (
<img
className={`avatar avatar-${size} ${className}`}
src={src}
alt={`${name || "GitHub"} avatar`}
onError={() => setFailed(true)}
/>
);
}
function StatCard({ title, value, icon: Icon, description, accent = "" }) {
return (
<article className={`stat-card ${accent}`}>
<div className="stat-card-top">
<span>{title}</span>
<div className="stat-icon"><Icon size={19} /></div>
</div>
<strong>{value}</strong>
<small>{description}</small>
</article>
);
}
function EmptyState({ message }) {
return (
<div className="empty-state">
<div className="empty-icon"><Code2 size={25} /></div>
<p>{message}</p>
</div>
);
}
function LoadingState({ message = "Loading GitHub data..." }) {
return (
<div className="loading-state">
<LoaderCircle className="spin" size={23} />
<span>{message}</span>
</div>
);
}
function ErrorMessage({ children, onClose }) {
return (
<div className="error-message">
<AlertCircle size={18} />
<span>{children}</span>
{onClose && (
<button
className="icon-button"
onClick={onClose}
aria-label="Dismiss error"
>
<X size={16} />
</button>
)}
</div>
);
}
function App() {
const [activePage, setActivePage] = useState("Overview");
const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
// Current GitHub developer
const [username, setUsername] = useState("");
const [profile, setProfile] = useState(null);
const [repositories, setRepositories] = useState([]);
const [events, setEvents] = useState([]);
const [loading, setLoading] = useState(false);
const [error, setError] = useState("");
const [backendOnline, setBackendOnline] = useState(false);
const [searchHistory, setSearchHistory] = useState(() => {
try {
const saved = JSON.parse(
localStorage.getItem("devpulse-search-history") || "[]"
);
return Array.isArray(saved) ? saved : [];
} catch {
return [];
}
});
// Registration
const [authMode, setAuthMode] = useState("login");
const [loginEmail, setLoginEmail] = useState("");
const [loginPassword, setLoginPassword] = useState("");
const [registerEmail, setRegisterEmail] = useState("");
const [registerPassword, setRegisterPassword] = useState("");
const [enteredOtp, setEnteredOtp] = useState("");
const [verificationToken, setVerificationToken] = useState("");
const [otpMessage, setOtpMessage] = useState("");
// Forgot-password flow: sensitive values stay in component state only.
const [forgotEmail, setForgotEmail] = useState("");
const [forgotOtp, setForgotOtp] = useState("");
const [resetToken, setResetToken] = useState("");
const [newPassword, setNewPassword] = useState("");
const [confirmNewPassword, setConfirmNewPassword] = useState("");
const [authLoading, setAuthLoading] = useState(false);
// Change password
const [currentPassword, setCurrentPassword] = useState("");
const [changeNewPassword, setChangeNewPassword] = useState("");
const [confirmChangePassword, setConfirmChangePassword] = useState("");
const [passwordMessage, setPasswordMessage] = useState("");
const [passwordLoading, setPasswordLoading] = useState(false);
// Account activity
const [accountActivities, setAccountActivities] = useState([]);
const [activityLoading, setActivityLoading] = useState(false);
const [activityError, setActivityError] = useState("");
// Delete account
const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
const [deleteAccountPassword, setDeleteAccountPassword] = useState("");
const [deleteAccountConfirmed, setDeleteAccountConfirmed] = useState(false);
const [deleteAccountMessage, setDeleteAccountMessage] = useState("");
const [deleteAccountLoading, setDeleteAccountLoading] = useState(false);
const [loggedInUser, setLoggedInUser] = useState(() => {
try {
return JSON.parse(localStorage.getItem("devpulse-user") || "null");
} catch {
return null;
}
});
// Personal profile
const [profileForm, setProfileForm] = useState(() => {
try {
const user = JSON.parse(
localStorage.getItem("devpulse-user") || "null"
);
return { ...emptyProfile, ...(user?.profile || {}) };
} catch {
return { ...emptyProfile };
}
});
// Comparison: manual and dashboard-added candidates
const [compareCount, setCompareCount] = useState(2);
const [compareUsernames, setCompareUsernames] = useState(
Array(60).fill("")
);
const [compareProgress, setCompareProgress] = useState({ completed: 0, total: 0 });
const [dashboardCompareCandidates, setDashboardCompareCandidates] =
useState(() => {
try {
const saved = JSON.parse(
localStorage.getItem("devpulse-dashboard-compare") || "[]"
);
return Array.isArray(saved) ? saved.slice(0, MAX_CANDIDATES) : [];
} catch {
return [];
}
});
const [comparisonResults, setComparisonResults] = useState([]);
const [compareLoading, setCompareLoading] = useState(false);
const [compareError, setCompareError] = useState("");
// Saved candidates
const [selectedTopCount, setSelectedTopCount] = useState(2);
const [savedCandidates, setSavedCandidates] = useState(() => {
try {
const saved = JSON.parse(
localStorage.getItem("devpulse-saved-candidates") || "[]"
);
return Array.isArray(saved) ? saved : [];
} catch {
return [];
}
});
const rankedSavedCandidates = useMemo(
() => [...savedCandidates].sort(
(a, b) => (b.score?.total || 0) - (a.score?.total || 0)
),
[savedCandidates]
);
// Settings
const [settings, setSettings] = useState(() => {
try {
return {
theme: "dark",
fontSize: "medium",
fontFamily: "DM Sans",
compact: false,
...JSON.parse(localStorage.getItem("devpulse-settings") || "{}")
};
} catch {
return {
theme: "dark",
fontSize: "medium",
fontFamily: "DM Sans",
compact: false
};
}
});
useEffect(() => {
document.body.classList.toggle(
"light-theme",
settings.theme === "light"
);
document.body.classList.toggle("compact-layout", settings.compact);
document.body.classList.remove(
"font-small", "font-medium", "font-large"
);
document.body.classList.add(`font-${settings.fontSize}`);
document.body.style.fontFamily =
`"${settings.fontFamily}", sans-serif`;
localStorage.setItem("devpulse-settings", JSON.stringify(settings));
}, [settings]);
useEffect(() => {
try {
localStorage.setItem(
"devpulse-saved-candidates",
JSON.stringify(savedCandidates)
);
} catch (err) {
console.error("Unable to save candidates:", err);
}
}, [savedCandidates]);
useEffect(() => {
try {
localStorage.setItem(
"devpulse-dashboard-compare",
JSON.stringify(dashboardCompareCandidates)
);
} catch (err) {
console.error("Unable to save comparison candidates:", err);
}
}, [dashboardCompareCandidates]);
useEffect(() => {
axios.get(`${API_URL}/health`)
.then(() => setBackendOnline(true))
.catch(() => setBackendOnline(false));
}, []);
// Fetch all public GitHub information for one developer
const fetchDeveloper = useCallback(async (requestedUsername) => {
const cleanUser = (requestedUsername || "").trim().replace(/^@/, "");
if (!cleanUser) {
setError("Enter a GitHub username.");
return;
}
setLoading(true);
setError("");
try {
const encoded = encodeURIComponent(cleanUser);
const [profileResponse, repoResponse, eventResponse] =
await Promise.all([
axios.get(`${API_URL}/github/users/${encoded}`),
axios.get(`${API_URL}/github/users/${encoded}/repos`),
axios.get(`${API_URL}/github/users/${encoded}/events`)
]);
const userProfile = profileResponse.data;
const userRepos = Array.isArray(repoResponse.data)
? repoResponse.data : [];
const userEvents = Array.isArray(eventResponse.data)
? eventResponse.data : [];
setProfile(userProfile);
setRepositories(userRepos);
setEvents(userEvents);
setUsername(userProfile.login || cleanUser);
setSearchHistory((previous) => {
const updated = [
cleanUser,
...previous.filter(
(item) => item.toLowerCase() !== cleanUser.toLowerCase()
)
].slice(0, 8);
localStorage.setItem(
"devpulse-search-history",
JSON.stringify(updated)
);
return updated;
});
} catch (err) {
setProfile(null);
setRepositories([]);
setEvents([]);
if (err.response?.status === 404) {
setError("GitHub user not found. Check the username.");
} else if (err.response?.status === 403) {
setError("GitHub API rate limit reached. Please try again later.");
} else {
setError(
"Unable to load developer data. Check that the backend is running."
);
}
} finally {
setLoading(false);
}
}, []);
const score = useMemo(
() => profile
? calculateDeveloperScore(profile, repositories, events)
: null,
[profile, repositories, events]
);
const totalStars = repositories.reduce(
(sum, repo) => sum + (Number(repo.stargazers_count) || 0), 0
);
const languageStats = repositories.reduce((result, repo) => {
if (repo.language) {
result[repo.language] = (result[repo.language] || 0) + 1;
}
return result;
}, {});
const languageLabels = Object.keys(languageStats);
const languageValues = Object.values(languageStats);
const activityByDate = events.reduce((result, event) => {
const date = event.created_at
? new Date(event.created_at).toLocaleDateString()
: "Unknown";
result[date] = (result[date] || 0) + 1;
return result;
}, {});
const activityChartData = {
labels: Object.keys(activityByDate).reverse(),
datasets: [{
label: "GitHub events",
data: Object.values(activityByDate).reverse(),
borderColor: "#9277ff",
backgroundColor: "rgba(146,119,255,0.13)",
fill: true,
tension: 0.38,
pointRadius: 3
}]
};
const languageChartData = {
labels: languageLabels,
datasets: [{
data: languageValues,
backgroundColor: [
"#9277ff", "#29c99a", "#f5b84b", "#ef6c91",
"#40a9e0", "#b18aff", "#8291a8"
],
borderWidth: 0,
hoverOffset: 7
}]
};
const chartOptions = {
responsive: true,
maintainAspectRatio: false,
plugins: {
legend: {
labels: {
color: "#aab2c5",
usePointStyle: true,
boxWidth: 8,
padding: 18
}
}
},
scales: {
x: {
ticks: { color: "#8791a7", maxRotation: 0, autoSkip: true },
grid: { color: "rgba(150,160,180,0.07)" }
},
y: {
beginAtZero: true,
ticks: { color: "#8791a7", precision: 0 },
grid: { color: "rgba(150,160,180,0.07)" }
}
}
};
const handleSearch = (event) => {
event.preventDefault();
fetchDeveloper(username);
};
// Add the currently viewed profile to the automatic comparison list
const handleAddCurrentToCompare = () => {
if (!profile || !score) return;
const candidate = {
profile,
repositories,
events,
score,
addedAt: new Date().toISOString(),
source: "Dashboard"
};
const alreadyAdded = dashboardCompareCandidates.some(
(item) =>
item.profile.login.toLowerCase() === profile.login.toLowerCase()
);
if (!alreadyAdded && dashboardCompareCandidates.length >= MAX_CANDIDATES) {
setCompareError("You can add a maximum of 60 candidates. Remove one before adding another.");
return;
}
setDashboardCompareCandidates((previous) => {
const exists = previous.some(
(item) =>
item.profile.login.toLowerCase() === profile.login.toLowerCase()
);
if (exists) {
return previous.map((item) =>
item.profile.login.toLowerCase() === profile.login.toLowerCase()
? candidate
: item
);
}
return [...previous, candidate];
});
setCompareError("");
};
const handleRemoveDashboardCandidate = (login) => {
setDashboardCompareCandidates((previous) =>
previous.filter(
(item) =>
item.profile.login.toLowerCase() !== login.toLowerCase()
)
);
};
// Get a complete GitHub record for manually entered users
const fetchComparisonCandidate = async (githubUsername) => {
const encoded = encodeURIComponent(githubUsername);
const [profileResponse, repoResponse, eventResponse] =
await Promise.all([
axios.get(`${API_URL}/github/users/${encoded}`),
axios.get(`${API_URL}/github/users/${encoded}/repos`),
axios.get(`${API_URL}/github/users/${encoded}/events`)
]);
const userProfile = profileResponse.data;
const userRepos = Array.isArray(repoResponse.data)
? repoResponse.data : [];
const userEvents = Array.isArray(eventResponse.data)
? eventResponse.data : [];
return {
profile: userProfile,
repositories: userRepos,
events: userEvents,
score: calculateDeveloperScore(
userProfile, userRepos, userEvents
),
source: "Manual Entry"
};
};
// Compare All: combines manual entries and dashboard-added profiles
const handleCompare = async (event) => {
event?.preventDefault();
const manualUsers = compareUsernames
.slice(0, compareCount)
.map((user) => (user || "").trim().replace(/^@/, ""))
.filter(Boolean);
const dashboardUsers = dashboardCompareCandidates.map(
(item) => item.profile.login
);
const uniqueNames = new Map();
[...dashboardUsers, ...manualUsers].forEach((name) => {
const clean = name.trim().replace(/^@/, "");
if (clean) uniqueNames.set(clean.toLowerCase(), clean);
});
const selectedUsers = [...uniqueNames.values()];
if (selectedUsers.length < 2) {
setCompareError(
"Add at least two different developers using Dashboard selection or Manual Entry."
);
return;
}
if (selectedUsers.length > MAX_CANDIDATES) {
setCompareError("A comparison can contain a maximum of 60 unique candidates.");
return;
}
setCompareLoading(true);
setCompareError("");
setComparisonResults([]);
setCompareProgress({ completed: 0, total: selectedUsers.length });
try {
const dashboardMap = new Map(
dashboardCompareCandidates.map((item) => [
item.profile.login.toLowerCase(),
item
])
);
const results = [];
// Limit concurrent candidate fetches to reduce GitHub API burst traffic.
for (let index = 0; index < selectedUsers.length; index += 2) {
const batch = selectedUsers.slice(index, index + 2);
const batchResults = await Promise.all(
batch.map(async (githubUsername) => {
const cached = dashboardMap.get(githubUsername.toLowerCase());
if (cached) return { ...cached, source: "Dashboard" };
return fetchComparisonCandidate(githubUsername);
})
);
results.push(...batchResults);
setCompareProgress({
completed: results.length,
total: selectedUsers.length
});
}
const ranked = results.sort(
(a, b) => b.score.total - a.score.total
);
setComparisonResults(ranked);
setSelectedTopCount(Math.min(2, ranked.length));
setActivePage("Compare");
} catch (err) {
if (err.response?.status === 404) {
setCompareError("One or more GitHub usernames were not found. Check the list and compare again.");
} else if (err.response?.status === 403) {
setCompareError("GitHub API rate limit reached. Wait for the limit to reset, then compare again.");
} else {
setCompareError(
"Unable to compare developers. Check that the backend is running."
);
}
} finally {
setCompareLoading(false);
}
};
// Save top candidates to the persistent shortlist
const handleSaveTopCandidates = () => {
const count = Number(selectedTopCount);
if (
!comparisonResults.length ||
!Number.isInteger(count) ||
count < 1 ||
count > comparisonResults.length
) {
setCompareError("Choose a valid number of candidates to save.");
return;
}
const topCandidates = comparisonResults.slice(0, count);
setSavedCandidates((previous) => {
const updated = [...previous];
topCandidates.forEach((person) => {
const candidate = {
profile: person.profile,
score: person.score,
repositories: person.repositories.length,
events: person.events.length,
savedAt: new Date().toISOString(),
comparisonRank: comparisonResults.findIndex(
(item) =>
item.profile.login.toLowerCase() ===
person.profile.login.toLowerCase()
) + 1
};
const existingIndex = updated.findIndex(
(item) =>
item.profile.login.toLowerCase() ===
person.profile.login.toLowerCase()
);
if (existingIndex >= 0) {
updated[existingIndex] = candidate;
} else {
updated.push(candidate);
}
});
return updated.sort(
(a, b) => (b.score?.total || 0) - (a.score?.total || 0)
);
});
setCompareError("");
};
const handleRemoveSavedCandidate = (login) => {
setSavedCandidates((previous) =>
previous.filter(
(item) =>
item.profile.login.toLowerCase() !== login.toLowerCase()
)
);
};
const handleClearSavedCandidates = () => setSavedCandidates([]);
// PDF report generator
const generateDeveloperReport = (person, rank, totalCandidates) => {
if (!person?.profile || !person?.score) return;
const doc = new jsPDF();
const p = person.profile;
const s = person.score;
const level = getCandidateLevel(s.total);
const left = 18;
let y = 20;
doc.setFont("helvetica", "bold");
doc.setFontSize(22);
doc.text("DevPulse Developer Report", left, y);
y += 10;
doc.setFont("helvetica", "normal");
doc.setFontSize(10);
doc.text("GitHub Developer Intelligence Platform", left, y);
y += 12;
doc.setFont("helvetica", "bold");
doc.setFontSize(16);
doc.text(p.name || p.login, left, y);
y += 8;
doc.setFont("helvetica", "normal");
doc.setFontSize(11);
doc.text(`GitHub username: @${p.login}`, left, y);
y += 7;
doc.text(`GitHub profile: ${p.html_url || "Not available"}`, left, y);
y += 7;
doc.text(`Report generated: ${new Date().toLocaleString()}`, left, y);
y += 12;
doc.setFont("helvetica", "bold");
doc.setFontSize(14);
doc.text("Ranking and Candidate Level", left, y);
y += 8;
doc.setFont("helvetica", "normal");
doc.setFontSize(11);
doc.text(`Comparison rank: ${rank} of ${totalCandidates}`, left, y);
y += 7;
doc.text(`DevPulse level: ${level}`, left, y);
y += 7;
doc.setFont("helvetica", "bold");
doc.setFontSize(13);
doc.text(`DevPulse score: ${s.total}/100`, left, y);
y += 12;
doc.setFontSize(14);
doc.text("GitHub Profile Metrics", left, y);
y += 8;
doc.setFont("helvetica", "normal");
doc.setFontSize(11);
const metrics = [
`Public repositories: ${p.public_repos ?? 0}`,
`Followers: ${p.followers ?? 0}`,
`Following: ${p.following ?? 0}`,
`Stars across loaded repositories: ${s.totalStars}`,
`Forks across loaded repositories: ${s.totalForks}`,
`Recent public events returned: ${person.events?.length ?? person.events ?? 0}`,
`Collaboration-related events: ${s.collaborationEvents}`,
`Account created: ${formatDate(p.created_at)}`,
`Location: ${p.location || "Not provided"}`,
`Company: ${p.company || "Not provided"}`
];
metrics.forEach((line) => {
doc.text(line, left, y);
y += 7;
});
y += 5;
doc.setFont("helvetica", "bold");
doc.setFontSize(14);
doc.text("Score Breakdown", left, y);
y += 8;
doc.setFont("helvetica", "normal");
doc.setFontSize(11);
const breakdown = [
`Repository engagement: ${s.repoScore}/25`,
`Community impact: ${s.communityScore}/25`,
`Activity snapshot: ${s.activityScore}/25`,
`Collaboration snapshot: ${s.collaborationScore}/25`
];
breakdown.forEach((line) => {
doc.text(line, left, y);
y += 7;
});
y += 8;
doc.setFont("helvetica", "bold");
doc.setFontSize(14);
doc.text("Repository Details", left, y);
y += 8;
doc.setFont("helvetica", "normal");
doc.setFontSize(9);
const repos = Array.isArray(person.repositories) ? person.repositories : [];
const repoLines = repos.map((repo, index) =>
`${index + 1}. ${repo.name || "Unnamed"} | ${repo.language || "N/A"} | Stars: ${repo.stargazers_count ||
0} | Forks: ${repo.forks_count || 0}`
);
const repoText = repoLines.length ? repoLines : ["No repository details returned."];
repoText.forEach((line) => {
const wrapped = doc.splitTextToSize(line, 174);
if (y + wrapped.length * 5 > 275) {
doc.addPage();
y = 20;
}
doc.text(wrapped, left, y);
y += wrapped.length * 5 + 1;
});
if (y > 245) {
doc.addPage();
y = 20;
}
y += 5;
doc.setFont("helvetica", "bold");
doc.setFontSize(14);
doc.text("Recent Activity Details", left, y);
y += 8;
doc.setFont("helvetica", "normal");
doc.setFontSize(9);
const recentEvents = Array.isArray(person.events) ? person.events : [];
const eventLines = recentEvents.map((event, index) =>
`${index + 1}. ${event.type || "GitHub event"} | ${event.repo?.name || "Repository unavailable"} |
${formatDate(event.created_at)}`
);
(eventLines.length ? eventLines : ["No recent public events returned."]).forEach((line) => {
const wrapped = doc.splitTextToSize(line, 174);
if (y + wrapped.length * 5 > 275) {
doc.addPage();
y = 20;
}
doc.text(wrapped, left, y);
y += wrapped.length * 5 + 1;
});
if (y > 245) {
doc.addPage();
y = 20;
}
y += 7;
doc.setFont("helvetica", "bold");
doc.setFontSize(12);
doc.text("Interpretation", left, y);
y += 7;
doc.setFont("helvetica", "normal");
doc.setFontSize(10);
const note = doc.splitTextToSize(
"The DevPulse score is an experimental indicator calculated from available public GitHub profile, repository and recent event data. It is not a verified measure of coding ability, work quality, experience or hiring suitability. GitHub's public Events API provides only a limited recent activity snapshot.",
170
);
doc.text(note, left, y);
const safeName = String(p.login || "developer").replace(
/[^a-z0-9_-]/gi,
"_"
);
doc.save(`DevPulse_Report_${safeName}.pdf`);
};
// Compact recruiter-facing PDF containing the important details for all candidates.
const generateCombinedReport = (candidateList = comparisonResults, reportTitle =
"DevPulse_All_Candidates") => {
const people = [...(candidateList || [])]
.filter((person) => person?.profile && person?.score)
.sort((a, b) => (b.score?.total || 0) - (a.score?.total || 0));
if (!people.length) return;
const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
const pageWidth = doc.internal.pageSize.getWidth();
const margin = 12;
let y = 16;
const addPageHeader = (continued = false) => {
doc.setFont("helvetica", "bold");
doc.setFontSize(17);
doc.text("DevPulse - Candidate Report", margin, 15);
doc.setFont("helvetica", "normal");
doc.setFontSize(8);
doc.text(
`Generated: ${new Date().toLocaleString()} | ${people.length} candidates${continued ? " | Continued"
: ""}`,
margin,
21
);
doc.setDrawColor(210);
doc.line(margin, 25, pageWidth - margin, 25);
y = 32;
};
addPageHeader();
doc.setFont("helvetica", "normal");
doc.setFontSize(8);
doc.text(
"Scores are experimental indicators based on available public GitHub data; they are not verified measures of coding ability or hiring suitability.",
margin,
y
);
y += 9;
const averageScore = people.reduce(
(sum, person) => sum + (Number(person.score.total) || 0),
0
) / people.length;
const highest = people[0];
doc.setFont("helvetica", "bold");
doc.setFontSize(10);
doc.text("Recruiter Summary", margin, y);
y += 6;
doc.setFont("helvetica", "normal");
doc.setFontSize(8);
doc.text(
`Total candidates: ${people.length} | Average DevPulse score: ${averageScore.toFixed(1)}/100 |
Highest score: ${highest.score.total}/100 (@${highest.profile.login})`,
margin,
y
);
y += 9;
const columns = [
{ title: "Rank", x: 13, w: 12 },
{ title: "Candidate", x: 26, w: 43 },
{ title: "GitHub", x: 70, w: 43 },
{ title: "Repos", x: 114, w: 15 },
{ title: "Followers", x: 130, w: 20 },
{ title: "Following", x: 151, w: 20 },
{ title: "Stars", x: 172, w: 17 },
{ title: "Forks", x: 190, w: 17 },
{ title: "Events", x: 208, w: 17 },
{ title: "Level", x: 226, w: 23 },
{ title: "Score", x: 250, w: 18 }
];
const drawTableHeader = () => {
doc.setFillColor(238, 235, 250);
doc.rect(margin, y - 5, pageWidth - margin * 2, 9, "F");
doc.setFont("helvetica", "bold");
doc.setFontSize(8);
columns.forEach((column) => doc.text(column.title, column.x, y));
y += 9;
};
drawTableHeader();
people.forEach((person, index) => {
if (y > 185) {
doc.addPage();
addPageHeader(true);
drawTableHeader();
}
const p = person.profile || {};
const score = person.score || {};
const values = [
String(index + 1),
String(p.name || p.login || "Unknown").slice(0, 24),
`@${p.login || "unknown"}`.slice(0, 25),
String(p.public_repos ?? 0),
String(p.followers ?? 0),
String(p.following ?? 0),
String(score.totalStars ?? 0),
String(score.totalForks ?? 0),
String(Array.isArray(person.events) ? person.events.length : 0),
getCandidateLevel(score.total || 0),
`${score.total || 0}/100`
];
doc.setFont("helvetica", index === 0 ? "bold" : "normal");
doc.setFontSize(8);
columns.forEach((column, columnIndex) => {
doc.text(values[columnIndex], column.x, y);
});
doc.setDrawColor(225);
doc.line(margin, y + 3, pageWidth - margin, y + 3);
y += 9;
});
if (y > 170) {
doc.addPage();
addPageHeader(true);
} else {
y += 8;
}
doc.setFont("helvetica", "bold");
doc.setFontSize(10);
doc.text("DevPulse Score Components (each out of 25)", margin, y);
y += 7;
doc.setFont("helvetica", "normal");
doc.setFontSize(8);
people.forEach((person, index) => {
if (y > 190) {
doc.addPage();
addPageHeader(true);
}
const p = person.profile || {};
const sc = person.score || {};
const line = `${index + 1}. @${p.login || "unknown"} | Repository ${sc.repoScore ?? 0}/25 |
Community ${sc.communityScore ?? 0}/25 | Activity ${sc.activityScore ?? 0}/25 | Collaboration
${sc.collaborationScore ?? 0}/25`;
doc.text(doc.splitTextToSize(line, pageWidth - margin * 2), margin, y);
y += 6;
});
doc.save(`${reportTitle}_${new Date().toISOString().slice(0, 10)}.pdf`);
};
// Login: the backend verifies the password against its BCrypt hash in PostgreSQL.
const handleLogin = async (event) => {
  event.preventDefault();
  const email = loginEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !loginPassword) {
    setOtpMessage("Enter a valid email address and password.");
    return;
  }
  setAuthLoading(true);
  setOtpMessage("");
  try {
    const response = await axios.post(`${API_URL}/auth/login`, { email, password: loginPassword });
    const savedProfile = (() => {
      try {
        return JSON.parse(localStorage.getItem(`devpulse-profile:${email}`) || "null");
      } catch { return null; }
    })();
    const publicUser = { userId: response.data?.userId, email: response.data?.email || email,
      emailVerified: true, profile: { ...emptyProfile, ...(savedProfile || {}) } };
    localStorage.setItem("devpulse-user", JSON.stringify(publicUser));
    setLoggedInUser(publicUser);
    setProfileForm({ ...emptyProfile, ...(savedProfile || {}) });
    setLoginPassword("");
    setOtpMessage("");
    setActivePage("Overview");
    setMobileMenuOpen(false);
  } catch (err) {
    setOtpMessage(err.response?.data?.message || err.response?.data?.error ||
      "Login failed. Check your email and password, then try again.");
  } finally { setAuthLoading(false); }
};

// Forgot password step 1: request a reset OTP for the registered email.
const handleRequestPasswordResetOtp = async (event) => {
  event.preventDefault();
  const email = forgotEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setOtpMessage("Please enter a valid email address.");
    return;
  }
  setAuthLoading(true);
  setOtpMessage("");
  try {
    const response = await axios.post(`${API_URL}/auth/forgot-password/request-otp`, { email });
    setForgotEmail(email);
    setForgotOtp("");
    setResetToken("");
    setOtpMessage(response.data?.message || "If an account exists for this email, a reset code has been sent.");
    setAuthMode("forgot-verify");
  } catch (err) {
    setOtpMessage(err.response?.data?.message || err.response?.data?.error ||
      "Unable to request a reset code. Please check the backend and email settings.");
  } finally {
    setAuthLoading(false);
  }
};

// Forgot password step 2: verify the OTP and keep the one-time reset token in memory.
const handleVerifyPasswordResetOtp = async (event) => {
  event.preventDefault();
  if (!/^\d{6}$/.test(forgotOtp)) {
    setOtpMessage("Enter the 6-digit password reset code sent to your email.");
    return;
  }
  setAuthLoading(true);
  setOtpMessage("");
  try {
    const response = await axios.post(`${API_URL}/auth/forgot-password/verify-otp`, {
      email: forgotEmail,
      otp: forgotOtp
    });
    if (!response.data?.resetToken) {
      throw new Error("The backend did not return a reset token. Please request a new code.");
    }
    setResetToken(response.data.resetToken);
    setForgotOtp("");
    setOtpMessage(response.data?.message || "OTP verified. You can now create a new password.");
    setAuthMode("forgot-password");
  } catch (err) {
    setOtpMessage(err.response?.data?.message || err.response?.data?.error || err.message ||
      "OTP verification failed. Check the code and try again.");
  } finally {
    setAuthLoading(false);
  }
};

// Forgot password step 3: update the password through the backend.
const handleResetPassword = async (event) => {
  event.preventDefault();
  if (newPassword.length < 10) {
    setOtpMessage("Password must contain at least 10 characters.");
    return;
  }
  if (newPassword !== confirmNewPassword) {
    setOtpMessage("The new passwords do not match.");
    return;
  }
  if (!resetToken) {
    setOtpMessage("Please verify your reset code again before changing the password.");
    setAuthMode("forgot-verify");
    return;
  }
  setAuthLoading(true);
  setOtpMessage("");
  try {
    const response = await axios.post(`${API_URL}/auth/forgot-password/reset`, {
      email: forgotEmail,
      resetToken,
      password: newPassword
    });
    setLoginEmail(forgotEmail);
    setLoginPassword("");
    setForgotOtp("");
    setResetToken("");
    setNewPassword("");
    setConfirmNewPassword("");
    setForgotEmail("");
    setOtpMessage(response.data?.message || "Password reset successfully. You can now log in.");
    setAuthMode("login");
  } catch (err) {
    setOtpMessage(err.response?.data?.message || err.response?.data?.error ||
      "Password reset failed. Your reset code may have expired; request a new one.");
  } finally {
    setAuthLoading(false);
  }
};

// Registration step 1: request a real email OTP from the Spring Boot backend.
const handleRegister = async (event) => {
event.preventDefault();
const email = registerEmail.trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
setOtpMessage("Please enter a valid email address.");
return;
}
setAuthLoading(true);
setOtpMessage("");
try {
const response = await axios.post(`${API_URL}/auth/register/request-otp`, { email });
setRegisterEmail(email);
setEnteredOtp("");
setVerificationToken("");
setOtpMessage(response.data?.message || "A verification code has been sent to your email.");
setAuthMode("verify");
} catch (err) {
setOtpMessage(
err.response?.data?.message || err.response?.data?.error ||
"Unable to send the verification code. Check the backend and email settings, then try again."
);
} finally {
setAuthLoading(false);
}
};

// Registration step 2: verify the OTP and retain the one-time token only in React state.
const handleVerifyOtp = async (event) => {
event.preventDefault();
if (!/^\d{6}$/.test(enteredOtp)) {
setOtpMessage("Enter the 6-digit verification code sent to your email.");
return;
}
setAuthLoading(true);
setOtpMessage("");
try {
const response = await axios.post(`${API_URL}/auth/register/verify-otp`, {
email: registerEmail,
otp: enteredOtp
});
if (!response.data?.verificationToken) {
throw new Error("The backend did not return a verification token. Please request a new code.");
}
setVerificationToken(response.data.verificationToken);
setEnteredOtp("");
setOtpMessage("Email verified successfully. Create your password to continue.");
setAuthMode("password");
} catch (err) {
setOtpMessage(
err.response?.data?.message || err.response?.data?.error || err.message ||
"OTP verification failed. Check the code and try again."
);
} finally {
setAuthLoading(false);
}
};

// Registration step 3: create the account. Never persist the password or verification token.
const handleCreateAccount = async (event) => {
event.preventDefault();
if (registerPassword.length < 10) {
setOtpMessage("Password must contain at least 10 characters.");
return;
}
if (!verificationToken) {
setOtpMessage("Please verify your email again before creating your account.");
setAuthMode("verify");
return;
}
setAuthLoading(true);
setOtpMessage("");
try {
await axios.post(`${API_URL}/auth/register/complete`, {
email: registerEmail,
verificationToken,
password: registerPassword
});
const publicUser = {
email: registerEmail,
emailVerified: true,
registeredAt: new Date().toISOString(),
profile: { ...emptyProfile }
};
// Store only non-sensitive display information in browser storage.
localStorage.setItem("devpulse-user", JSON.stringify(publicUser));
localStorage.setItem(`devpulse-profile:${registerEmail}`, JSON.stringify(publicUser.profile));
setLoggedInUser(publicUser);
setProfileForm({ ...emptyProfile });
setRegisterPassword("");
setRegisterEmail("");
setEnteredOtp("");
setVerificationToken("");
setOtpMessage("");
setAuthMode("email");
setActivePage("Overview");
setMobileMenuOpen(false);
} catch (err) {
setOtpMessage(
err.response?.data?.message || err.response?.data?.error ||
"Account creation failed. Your verification may have expired; request a new code and try again."
);
} finally {
setAuthLoading(false);
}
};

const updateProfileField = (field, value) => {
setProfileForm((previous) => ({
...previous,
[field]: value
}));
};
const handleProfilePhoto = (event) => {
const file = event.target.files?.[0];
if (!file) return;
if (!file.type.startsWith("image/")) {
alert("Please select an image file.");
event.target.value = "";
return;
}
if (file.size > 2 * 1024 * 1024) {
alert("Please select an image smaller than 2 MB.");
event.target.value = "";
return;
}
const reader = new FileReader();
reader.onload = () => updateProfileField("photo", reader.result);
reader.readAsDataURL(file);
};
const handleSaveProfile = (event) => {
event.preventDefault();
const updatedUser = {
...loggedInUser,
profile: {
...profileForm,
name: profileForm.name.trim()
}
};
try {
localStorage.setItem("devpulse-user", JSON.stringify(updatedUser));
localStorage.setItem(`devpulse-profile:${loggedInUser.email}`, JSON.stringify(updatedUser.profile));
setLoggedInUser(updatedUser);
alert("Profile saved successfully.");
} catch {
alert("Unable to save profile. The selected photo may be too large.");
}
};
const updateSetting = (field, value) => {
setSettings((previous) => ({
...previous,
[field]: value
}));
};


// Log out of the current browser session without deleting saved account data.
const handleLogout = async () => {
  try {
    await axios.post(`${API_URL}/auth/logout`);
  } catch (error) {
    console.error("Backend logout failed:", error);
  } finally {
    if (loggedInUser?.email && loggedInUser?.profile) {
      localStorage.setItem(
        `devpulse-profile:${loggedInUser.email}`,
        JSON.stringify(loggedInUser.profile)
      );
    }

    localStorage.removeItem("devpulse-user");
    setLoggedInUser(null);
    setProfileForm({ ...emptyProfile });
    setUsername("");
    setProfile(null);
  }
};

// Change account password.
const handleChangePassword = async (e) => {
  e.preventDefault();

  setPasswordMessage("");

  if (changeNewPassword.length < 10) {
    setPasswordMessage(
      "New password must contain at least 10 characters."
    );
    return;
  }

  if (changeNewPassword !== confirmChangePassword) {
    setPasswordMessage("New passwords do not match.");
    return;
  }

  setPasswordLoading(true);

  try {
    const response = await axios.post(
      `${API_URL}/auth/change-password`,
      {
        currentPassword,
        newPassword: changeNewPassword
      }
    );

    setPasswordMessage(
      response.data.message || "Password changed successfully."
    );

    setCurrentPassword("");
    setChangeNewPassword("");
    setConfirmChangePassword("");
  } catch (error) {
    setPasswordMessage(
      error.response?.data?.message ||
      "Unable to change password. Please try again."
    );
  } finally {
    setPasswordLoading(false);
  }
};

const loadAccountActivity = async () => {
  setActivityLoading(true);
  setActivityError("");

  try {
    const response = await axios.get(`${API_URL}/account-activity`);
    setAccountActivities(response.data);
  } catch (error) {
    console.error("Failed to load account activity:", error);
    setActivityError(
      error.response?.data?.message ||
      "Unable to load account activity."
    );
  } finally {
    setActivityLoading(false);
  }
};
// Permanently delete the current account.
const handleDeleteAccount = async (e) => {
  e.preventDefault();
  setDeleteAccountMessage("");

  if (!deleteAccountConfirmed) {
    setDeleteAccountMessage(
      "Please confirm that you understand this action is permanent."
    );
    return;
  }

  setDeleteAccountLoading(true);

  try {
    await axios.delete(`${API_URL}/auth/delete-account`, {
      data: {
        currentPassword: deleteAccountPassword
      }
    });

    const email = loggedInUser?.email;

    if (email) {
      localStorage.removeItem(`devpulse-profile:${email}`);
    }

    localStorage.removeItem("devpulse-user");

    setLoggedInUser(null);
    setProfileForm({ ...emptyProfile });
    setUsername("");
    setProfile(null);

    setDeleteAccountPassword("");
    setDeleteAccountConfirmed(false);
    setDeleteAccountMessage("");
    setAuthMode("login");
  } catch (error) {
    setDeleteAccountMessage(
      error.response?.data?.message ||
      "Unable to delete your account. Please try again."
    );
  } finally {
    setDeleteAccountLoading(false);
  }
};

const pageDescriptions = {
Overview: "Your GitHub analytics workspace",
Developers: "Developer profile intelligence",
Repositories: "Repository insights",
Activity: "Recent GitHub activity",
Compare: "Compare developers from both selection methods",
Leaderboard: "Rank candidates by level and DevPulse score",
Settings: "Customize your DevPulse experience",
Profile: "Manage your personal information"
};
// Authentication screen
const renderAuthentication = () => (
<main className="registration-screen">
<div className="registration-background-glow registration-glow-one" />
<div className="registration-background-glow registration-glow-two" />
<section className="registration-layout">
<div className="registration-brand-panel">
<div className="registration-brand">
<div className="registration-brand-icon">
<Activity size={25} />
</div>
<div>
<strong>DevPulse</strong>
<span>DEVELOPER INTELLIGENCE</span>
</div>
</div>
<div className="registration-hero-copy">
<span className="registration-eyebrow">
GITHUB DEVELOPER ANALYTICS
</span>
<h1>
Understand developer performance.
<span> Make better decisions.</span>
</h1>
<p>
Explore GitHub profiles, compare developers, analyze repository
activity and build a data-driven candidate shortlist.
</p>
</div>
<div className="registration-feature-list">
<div>
<span className="registration-feature-icon">
<GitPullRequest size={18} />
</span>
<span>
<strong>Developer comparison</strong>
<small>Compare public GitHub activity and profiles.</small>
</span>
</div>
<div>
<span className="registration-feature-icon">
<TrendingUp size={18} />
</span>
<span>
<strong>Performance insights</strong>
<small>Explore repository, community and activity metrics.</small>
</span>
</div>
<div>
<span className="registration-feature-icon">
<Trophy size={18} />
</span>
<span>
<strong>Candidate leaderboard</strong>
<small>Organize candidates by DevPulse score.</small>
</span>
</div>
</div>
<div className="registration-brand-footer">
<span>© {new Date().getFullYear()} DevPulse</span>
<span>Built for developer intelligence</span>
</div>
</div>
<div className="registration-form-panel">
<div className="registration-form-card">
<div className="registration-mobile-brand">
<div className="registration-brand-icon">
<Activity size={23} />
</div>
<strong>DevPulse</strong>
</div>
<div className="registration-form-heading">
<span className="registration-step">
{authMode === "login" ? "WELCOME BACK" : authMode === "email"
? "STEP 01 · EMAIL" : authMode === "verify"
? "STEP 02 · VERIFICATION" : authMode === "password"
? "STEP 03 · PASSWORD" : authMode === "forgot-email"
? "PASSWORD RECOVERY · EMAIL" : authMode === "forgot-verify"
? "PASSWORD RECOVERY · OTP" : "PASSWORD RECOVERY · NEW PASSWORD"}
</span>
<h2>
{authMode === "login" ? "Log in to DevPulse" : authMode === "email"
? "Create your account" : authMode === "verify"
? "Verify your email" : authMode === "password" ? "Create your password"
: authMode === "forgot-email" ? "Reset your password"
: authMode === "forgot-verify" ? "Verify reset code" : "Create a new password"}
</h2>
<p>
{authMode === "login" ? "Enter your registered email and password to continue." : authMode === "email"
? "Start with your email address." : authMode === "verify"
? `Enter the verification code for ${registerEmail}.` : authMode === "password"
? "Your email is verified. Create a password to continue."
: authMode === "forgot-email" ? "Enter your registered email. We will send you a password reset code."
: authMode === "forgot-verify" ? `Enter the 6-digit reset code sent to ${forgotEmail}.`
: "Your email is verified. Choose a new password for your account."}
</p>
</div>
{authMode === "login" && (
<form className="registration-form" onSubmit={handleLogin}>
<div className="registration-field">
<label htmlFor="login-email">Email address</label>
<div className="registration-input-wrap"><Mail size={17} />
<input id="login-email" type="email" value={loginEmail}
onChange={(e) => setLoginEmail(e.target.value)} placeholder="you@example.com"
autoComplete="email" required /></div></div>
<div className="registration-field">
<label htmlFor="login-password">Password</label>
<div className="registration-input-wrap"><Lock size={17} />
<input id="login-password" type="password" value={loginPassword}
onChange={(e) => setLoginPassword(e.target.value)} placeholder="Enter your password"
autoComplete="current-password" required /></div></div>
<div style={{ display: "flex", justifyContent: "flex-end", marginTop: "-8px", marginBottom: "4px" }}>
<button type="button" className="registration-back-button" style={{ padding: 0, border: 0, background: "transparent" }}
onClick={() => { setForgotEmail(loginEmail.trim().toLowerCase()); setForgotOtp(""); setResetToken(""); setNewPassword(""); setConfirmNewPassword(""); setOtpMessage(""); setAuthMode("forgot-email"); }}>
Forgot password?
</button>
</div>
{otpMessage && <div className="registration-notice"><AlertCircle size={16} /><span>{otpMessage}</span></div>}
<button className="registration-submit" type="submit" disabled={authLoading}>
{authLoading ? <><LoaderCircle className="spin" size={17} /> Signing in...</> : <>Log in <span>→</span></>}
</button></form>)}
{authMode === "forgot-email" && (
<form className="registration-form" onSubmit={handleRequestPasswordResetOtp}>
<div className="registration-field">
<label htmlFor="forgot-email">Registered email address</label>
<div className="registration-input-wrap"><Mail size={17} />
<input id="forgot-email" type="email" value={forgotEmail}
onChange={(e) => setForgotEmail(e.target.value)} placeholder="you@example.com"
autoComplete="email" required /></div>
</div>
{otpMessage && <div className="registration-notice"><AlertCircle size={16} /><span>{otpMessage}</span></div>}
<button className="registration-submit" type="submit" disabled={authLoading}>
{authLoading ? <><LoaderCircle className="spin" size={17} /> Sending code...</> : <>Send reset code <span>→</span></>}
</button>
<button className="registration-back-button" type="button" onClick={() => { setAuthMode("login"); setOtpMessage(""); setForgotEmail(""); }}>← Back to login</button>
</form>
)}
{authMode === "forgot-verify" && (
<form className="registration-form" onSubmit={handleVerifyPasswordResetOtp}>
<div className="registration-verification-icon"><Mail size={25} /></div>
<div className="registration-notice"><Mail size={16} /><span>If an account exists for {forgotEmail}, a 6-digit reset code has been sent. Check your inbox and spam folder.</span></div>
<div className="registration-field">
<label htmlFor="forgot-otp">Password reset code</label>
<input id="forgot-otp" className="registration-otp-input" value={forgotOtp}
onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
placeholder="000000" inputMode="numeric" maxLength={6} autoComplete="one-time-code" required />
</div>
{otpMessage && <div className="registration-notice"><AlertCircle size={16} /><span>{otpMessage}</span></div>}
<button className="registration-submit" type="submit" disabled={authLoading || forgotOtp.length !== 6}>
{authLoading ? <><LoaderCircle className="spin" size={17} /> Verifying...</> : <>Verify code <CheckCircle2 size={17} /></>}
</button>
<button className="registration-back-button" type="button" onClick={() => { setAuthMode("forgot-email"); setForgotOtp(""); setOtpMessage(""); setResetToken(""); }}>← Change email</button>
</form>
)}
{authMode === "forgot-password" && (
<form className="registration-form" onSubmit={handleResetPassword}>
<div className="registration-notice"><CheckCircle2 size={16} /><span>Email verified: {forgotEmail}</span></div>
<div className="registration-field">
<label htmlFor="new-password">New password</label>
<div className="registration-input-wrap"><Lock size={17} />
<input id="new-password" type="password" value={newPassword}
onChange={(e) => setNewPassword(e.target.value)} placeholder="Enter a new password"
autoComplete="new-password" minLength={10} required /></div>
<small>Use at least 10 characters.</small>
</div>
<div className="registration-field">
<label htmlFor="confirm-new-password">Confirm new password</label>
<div className="registration-input-wrap"><Lock size={17} />
<input id="confirm-new-password" type="password" value={confirmNewPassword}
onChange={(e) => setConfirmNewPassword(e.target.value)} placeholder="Re-enter your new password"
autoComplete="new-password" minLength={10} required /></div>
</div>
{otpMessage && <div className="registration-notice"><AlertCircle size={16} /><span>{otpMessage}</span></div>}
<button className="registration-submit" type="submit" disabled={authLoading || !resetToken}>
{authLoading ? <><LoaderCircle className="spin" size={17} /> Updating password...</> : <>Update password <CheckCircle2 size={17} /></>}
</button>
<button className="registration-back-button" type="button" onClick={() => {
setAuthMode("forgot-email"); setForgotOtp(""); setResetToken("");
setNewPassword(""); setConfirmNewPassword(""); setOtpMessage("");
}}>← Request a new reset code</button>
</form>
)}

{authMode === "email" && (
<form className="registration-form" onSubmit={handleRegister}>
<div className="registration-field">
<label htmlFor="register-email">Email address</label>
<div className="registration-input-wrap">
<Mail size={17} />
<input
id="register-email"
type="email"
value={registerEmail}
onChange={(e) => setRegisterEmail(e.target.value)}
placeholder="you@example.com"
autoComplete="email"
required
/>
</div>
</div>
{otpMessage && (
<div className="registration-notice">
<AlertCircle size={16} />
<span>{otpMessage}</span>
</div>
)}
<button className="registration-submit" type="submit" disabled={authLoading}>
{authLoading ? <><LoaderCircle className="spin" size={17} /> Sending code...</> : <>Continue <span>→</span></>}
</button>
</form>
)}
{authMode === "verify" && (
<form className="registration-form" onSubmit={handleVerifyOtp}>
<div className="registration-verification-icon">
<Mail size={25} />
</div>
<div className="registration-notice">
<Mail size={16} />
<span>We sent a 6-digit verification code to {registerEmail}. Check your inbox and spam folder.</span>
</div>
<div className="registration-field">
<label htmlFor="register-otp">Verification code</label>
<input
id="register-otp"
className="registration-otp-input"
value={enteredOtp}
onChange={(e) =>
setEnteredOtp(
e.target.value.replace(/\D/g, "").slice(0, 6)
)
}
placeholder="000000"
inputMode="numeric"
maxLength={6}
autoComplete="one-time-code"
required
/>
</div>
{otpMessage && (
<div className="registration-notice">
<AlertCircle size={16} />
<span>{otpMessage}</span>
</div>
)}
<button className="registration-submit" type="submit" disabled={authLoading || enteredOtp.length !== 6}>
{authLoading ? <><LoaderCircle className="spin" size={17} /> Verifying...</> : <>Verify email <CheckCircle2 size={17} /></>}
</button>
<button
className="registration-back-button"
type="button"
onClick={() => {
setAuthMode("email");
setOtpMessage("");
setVerificationToken("");
setEnteredOtp("");
}}
>
← Change email
</button>
</form>
)}
{authMode === "password" && (
<form
className="registration-form"
onSubmit={handleCreateAccount}
>
<div className="registration-notice">
<CheckCircle2 size={16} />
<span>Email verified: {registerEmail}</span>
</div>
<div className="registration-field">
<label htmlFor="register-password">Create password</label>
<div className="registration-input-wrap">
<Lock size={17} />
<input
id="register-password"
type="password"
value={registerPassword}
onChange={(e) => setRegisterPassword(e.target.value)}
placeholder="Create a secure password"
autoComplete="new-password"
minLength={10}
required
/>
</div>
<small>Use at least 10 characters.</small>
</div>
{otpMessage && (
<div className="registration-notice">
<AlertCircle size={16} />
<span>{otpMessage}</span>
</div>
)}
<button className="registration-submit" type="submit" disabled={authLoading || !verificationToken}>
{authLoading ? <><LoaderCircle className="spin" size={17} /> Creating account...</> : <>Register and open dashboard <CheckCircle2 size={17} /></>}
</button>
</form>
)}
{(authMode === "login" || authMode === "email") && (
<div className="registration-auth-switch">
{authMode === "login" ? <><span>New to DevPulse?</span>{" "}
<button type="button" onClick={() => { setAuthMode("email"); setOtpMessage(""); setLoginPassword(""); }}>Create an account</button></>
: <><span>Already have an account?</span>{" "}
<button type="button" onClick={() => { setAuthMode("login"); setOtpMessage(""); setRegisterEmail(""); setRegisterPassword(""); setEnteredOtp(""); setVerificationToken(""); }}>Log in</button></>}
</div>)}
<div className="registration-security-note">
<Lock size={14} />
<span>
Registration and login are verified by the backend. Passwords are stored as BCrypt hashes in PostgreSQL and are never saved in browser storage.
</span>
</div>
</div>
</div>
</section>
</main>
);
// Shared GitHub search form
const renderSearchForm = () => (
<form className="search-form" onSubmit={handleSearch}>
<Search size={19} />
<input
value={username}
onChange={(e) => setUsername(e.target.value)}
placeholder="GitHub username"
autoComplete="off"
/>
<button type="submit" disabled={loading}>
{loading
? <LoaderCircle className="spin" size={17} />
: "Analyze developer"}
</button>
</form>
);
// Button shown on the currently viewed developer
const renderAddToCompareButton = () => {
if (!profile) return null;
const alreadyAdded = dashboardCompareCandidates.some(
(item) =>
item.profile.login.toLowerCase() ===
profile.login.toLowerCase()
);
return (
<button
type="button"
className="secondary-button"
onClick={handleAddCurrentToCompare}
>
{alreadyAdded ? <CheckCircle2 size={16} /> : <UserPlus size={16} />}
{alreadyAdded ? "Update in Compare" : "Add to Compare"}
</button>
);
};
// Overview
const renderOverview = () => (
<>
<section className="welcome-section">
<div>
<span className="eyebrow">DEVELOPER INTELLIGENCE</span>
<h2>GitHub overview</h2>
<p>
Enter any public GitHub username to explore developer profiles,
repository activity and community engagement.
</p>
</div>
{profile && (
<button
className="secondary-button"
onClick={() => fetchDeveloper(username)}
disabled={loading}
>
<RefreshCw size={16} /> Refresh data
</button>
)}
</section>
{renderSearchForm()}
{searchHistory.length > 0 && (
<div className="history-row">
<span>Recent searches</span>
{searchHistory.map((item) => (
<button
type="button"
key={item}
onClick={() => fetchDeveloper(item)}
>
{item}
</button>
))}
</div>
)}
{!profile && !loading && (
<div className="panel">
<EmptyState message="Welcome to DevPulse! Enter a GitHub username above to start analyzing a
developer. Your dashboard will display profile statistics, repositories, activity and performance insights
here." />
</div>
)}
{profile && score && (
<>
<div className="panel profile-panel">
<div className="profile-main">
<Avatar src={profile.avatar_url} name={profile.login} />
<div className="profile-details">
<h3>{profile.name || profile.login}</h3>
<a href={profile.html_url} target="_blank" rel="noreferrer">
@{profile.login} <ExternalLink size={13} />
</a>
<p>{profile.bio || "No public bio provided."}</p>
<div className="profile-meta">
{profile.location && (
<span><MapPin size={14} />{profile.location}</span>
)}
{profile.company && (
<span><Building2 size={14} />{profile.company}</span>
)}
<span>
<CalendarDays size={14} />
Joined {formatDate(profile.created_at)}
</span>
</div>
</div>
<div className="large-score">
<strong>{score.total}</strong>
<span>DevPulse score / 100</span>
</div>
</div>
<div className="profile-save-actions">
{renderAddToCompareButton()}
<button
type="button"
className="secondary-button"
onClick={() => setActivePage("Compare")}
>
<GitPullRequest size={16} />
Open Compare
</button>
</div>
</div>
<div className="stats-grid">
<StatCard
title="Public repositories"
value={formatNumber(profile.public_repos)}
icon={GitBranch}
description="Repositories on GitHub"
/>
<StatCard
title="Total stars"
value={formatNumber(totalStars)}
icon={Star}
description="Stars across loaded repositories"
/>
<StatCard
title="Followers"
value={formatNumber(profile.followers)}
icon={UsersRound}
description="GitHub followers"
/>
<StatCard
title="DevPulse score"
value={`${score.total}/100`}
icon={TrendingUp}
description="Experimental public activity indicator"
/>
</div>
<div className="content-grid">
<div className="panel chart-panel">
<div className="panel-heading">
<div>
<h3>Recent activity</h3>
<p>Events returned by the GitHub API</p>
</div>
<Activity size={19} />
</div>
<div className="chart-area">
{events.length ? (
<Line data={activityChartData} options={chartOptions} />
) : (
<EmptyState message="No recent public events were returned." />
)}
</div>
</div>
<div className="panel chart-panel">
<div className="panel-heading">
<div>
<h3>Languages</h3>
<p>Languages in loaded repositories</p>
</div>
<Code2 size={19} />
</div>
<div className="chart-area doughnut-area">
{languageLabels.length ? (
<Doughnut
data={languageChartData}
options={{
responsive: true,
maintainAspectRatio: false,
plugins: {
legend: {
position: "bottom",
labels: {
color: "#aab2c5",
padding: 16,
usePointStyle: true,
boxWidth: 8
}
}
}
}}
/>
) : (
<EmptyState message="No language information available." />
)}
</div>
</div>
</div>
<div className="panel">
<div className="panel-heading">
<div>
<h3>Developer score breakdown</h3>
<p>Experimental score based on available public GitHub data</p>
</div>
<Trophy size={19} />
</div>
<div className="score-breakdown">
{[
["Repository engagement", score.repoScore],
["Community impact", score.communityScore],
["Activity snapshot", score.activityScore],
["Collaboration snapshot", score.collaborationScore]
].map(([label, value]) => (
<div className="score-item" key={label}>
<div className="score-label">
<span>{label}</span>
<strong>{value}/25</strong>
</div>
<div className="progress-track">
<div
className="progress-fill"
style={{ width: `${value * 4}%` }}
/>
</div>
</div>
))}
</div>
</div>
</>
)}
</>
);
// Developers
const renderDevelopers = () => (
<>
<section className="page-intro">
<h2>Developer profile</h2>
<p>Search a public GitHub username to inspect their profile and metrics.</p>
</section>
{renderSearchForm()}
{searchHistory.length > 0 && (
<div className="history-row">
<span>Recent searches</span>
{searchHistory.map((item) => (
<button type="button" key={item} onClick={() => fetchDeveloper(item)}>
{item}
</button>
))}
</div>
)}
{profile && score && (
<div className="panel profile-panel">
<div className="profile-main">
<Avatar src={profile.avatar_url} name={profile.login} />
<div className="profile-details">
<h3>{profile.name || profile.login}</h3>
<a href={profile.html_url} target="_blank" rel="noreferrer">
@{profile.login} <ExternalLink size={13} />
</a>
<p>{profile.bio || "No public bio provided."}</p>
<div className="profile-meta">
{profile.location && (
<span><MapPin size={14} />{profile.location}</span>
)}
{profile.company && (
<span><Building2 size={14} />{profile.company}</span>
)}
<span>
<CalendarDays size={14} />
Joined {formatDate(profile.created_at)}
</span>
</div>
</div>
<div className="large-score">
<strong>{score.total}</strong>
<span>DevPulse score / 100</span>
</div>
</div>
<div className="profile-save-actions">
{renderAddToCompareButton()}
<button
type="button"
className="secondary-button"
onClick={() => setActivePage("Compare")}
>
<GitPullRequest size={16} /> Open Compare
</button>
</div>
<div className="stats-grid profile-stats">
<StatCard
title="Repositories"
value={formatNumber(profile.public_repos)}
icon={GitBranch}
description="Public repositories"
/>
<StatCard
title="Followers"
value={formatNumber(profile.followers)}
icon={Users}
description="Followers"
/>
<StatCard
title="Following"
value={formatNumber(profile.following)}
icon={UsersRound}
description="Following"
/>
<StatCard
title="Stars received"
value={formatNumber(totalStars)}
icon={Star}
description="Across loaded repositories"
/>
</div>
</div>
)}
{!profile && !loading && (
<EmptyState message="Search for a GitHub username to view a developer profile." />
)}
</>
);
// Repositories
const renderRepositories = () => (
<>
<section className="page-intro">
<h2>Repositories</h2>
<p>Public repositories for {profile ? `@${profile.login}` : "the selected developer"}.</p>
</section>
{repositories.length ? (
<div className="repository-grid">
{repositories.map((repo) => (
<article className="panel repository-card" key={repo.id}>
<div className="repo-title">
<GitBranch size={18} />
<a href={repo.html_url} target="_blank" rel="noreferrer">
{repo.name}
</a>
<ExternalLink size={13} />
</div>
<p>{repo.description || "No description provided."}</p>
<div className="repo-meta">
{repo.language && (
<span><Code2 size={14} />{repo.language}</span>
)}
<span><Star size={14} />{formatNumber(repo.stargazers_count)}</span>
<span><GitFork size={14} />{formatNumber(repo.forks_count)}</span>
</div>
<small>Updated {formatDate(repo.updated_at)}</small>
</article>
))}
</div>
) : (
<EmptyState message="No repositories to display. Load a developer profile first." />
)}
</>
);
// Activity
const renderActivity = () => (
<>
<section className="page-intro">
<h2>Recent activity</h2>
<p>
{profile
? `Recent public events returned for @${profile.login}.`
: "Search for a developer to view recent public events."}
</p>
</section>
{events.length ? (
<div className="panel timeline">
{events.map((event) => (
<div className="timeline-item" key={event.id}>
<div className="timeline-icon"><Activity size={17} /></div>
<div className="timeline-content">
<strong>{getEventDescription(event)} </strong>
<a
href={`https://github.com/${event.repo?.name || profile?.login}`}
target="_blank"
rel="noreferrer"
>
{event.repo?.name || "GitHub"}
</a>
<p>{event.type || "GitHub event"} · {formatDate(event.created_at)}</p>
</div>
</div>
))}
</div>
) : (
<EmptyState message="No recent public events to display. Load a developer profile first." />
)}
<p className="note">
GitHub's public Events API provides a limited recent activity snapshot,
not a complete contribution history.
</p>
</>
);
// Compare page
const renderCompare = () => {
const winner = comparisonResults[0];
return (
<div className="professional-compare-page">
<section className="compare-hero">
<div>
<span className="eyebrow">DEVELOPER INTELLIGENCE</span>
<h2>Developer Comparison</h2>
<p>
Compare developers selected from the dashboard or entered
manually. Compare All combines both groups into one ranking.
</p>
</div>
<div className="compare-hero-icon">
<GitPullRequest size={34} />
</div>
</section>
{/* Automatic selection section */}
<section className="panel">
<div className="compare-section-heading">
<div>
<span className="eyebrow">AUTOMATIC SELECTION</span>
<h2>Added from Dashboard</h2>
<p>
Profiles you added while viewing their GitHub dashboard page.
</p>
</div>
<span className="candidate-count">
{dashboardCompareCandidates.length}/60 added
</span>
</div>
{dashboardCompareCandidates.length === 0 ? (
<EmptyState message="No profiles added yet. Open Overview or Developers, search for a GitHub
user, and click Add to Compare." />
) : (
<div className="saved-candidates-list">
{dashboardCompareCandidates.map((person) => (
<div
className="saved-candidate-row"
key={person.profile.login}
>
<Avatar
src={person.profile.avatar_url}
name={person.profile.login}
size="small"
/>
<div className="saved-candidate-info">
<strong>{person.profile.name || person.profile.login}</strong>
<a
href={person.profile.html_url}
target="_blank"
rel="noreferrer"
>
@{person.profile.login}
</a>
</div>
<div className="saved-candidate-score">
<strong>{person.score.total}</strong>
<span>/100</span>
</div>
<button
type="button"
className="icon-button remove-button"
onClick={() =>
handleRemoveDashboardCandidate(person.profile.login)
}
title="Remove from comparison"
aria-label={`Remove ${person.profile.login}`}
>
<X size={17} />
</button>
</div>
))}
</div>
)}
</section>
{/* Manual entry section */}
<form className="compare-form panel" onSubmit={handleCompare}>
<div className="compare-form-heading">
<div>
<span className="eyebrow">MANUAL ENTRY</span>
<h3>Enter GitHub usernames</h3>
<p>Add developers directly by entering their GitHub usernames.</p>
</div>
<span className="compare-step-label">MANUAL</span>
</div>
<div className="compare-count-section">
<label htmlFor="compareCount">Number of manual entries</label>
<select
id="compareCount"
value={compareCount}
onChange={(e) => {
setCompareCount(Number(e.target.value));
setCompareError("");
}}
>
{Array.from({ length: 59 }, (_, index) => index + 2).map(
(number) => (
<option key={number} value={number}>
{number} Developers
</option>
)
)}
</select>
<small>Choose between 2 and 60 manual username fields. The combined total cannot exceed 60
candidates.</small>
</div>
<div className="compare-candidates-grid">
{Array.from({ length: compareCount }, (_, index) => (
<label className="compare-candidate-input" key={index}>
<span>
<span className="candidate-number">
{String(index + 1).padStart(2, "0")}
</span>
{" "}Developer {index + 1}
</span>
<div className="compare-input-wrapper">
<span className="compare-at-symbol">@</span>
<input
type="text"
value={compareUsernames[index] || ""}
onChange={(e) => {
const updated = [...compareUsernames];
updated[index] = e.target.value;
setCompareUsernames(updated);
}}
placeholder="GitHub username"
autoComplete="off"
/>
</div>
</label>
))}
</div>
{compareError && <ErrorMessage>{compareError}</ErrorMessage>}
<div className="compare-submit-area">
<div>
<strong>Ready to compare everyone?</strong>
<small>
Dashboard-added profiles and manual usernames will be combined.
Add 2–60 unique GitHub developers. Duplicate usernames count once.
</small>
</div>
<button type="submit" disabled={compareLoading}>
{compareLoading ? (
<>
<LoaderCircle className="spin" size={17} />
Comparing...
</>
) : (
<>
<GitPullRequest size={17} />
Compare All
</>
)}
</button>
</div>
</form>
{compareLoading && (
<div className="compare-loading-panel">
<LoadingState message={`Comparing candidates: ${compareProgress.completed} of
${compareProgress.total} completed...`} />
<p>Fetching profile, repository and recent activity data in small batches to reduce API bursts.</p>
<div className="progress-track">
<div className="progress-fill" style={{ width: `${compareProgress.total ?
(compareProgress.completed / compareProgress.total) * 100 : 0}%` }} />
</div>
</div>
)}
{winner && !compareLoading && (
<>
<section className="compare-winner-panel">
<div className="winner-crown"><Trophy size={29} /></div>
<div className="winner-main">
<span className="winner-label">TOP RANKED DEVELOPER</span>
<h2>{winner.profile.name || winner.profile.login}</h2>
<a
href={winner.profile.html_url}
target="_blank"
rel="noreferrer"
>
@{winner.profile.login} <ExternalLink size={13} />
</a>
<p>
Highest DevPulse score among {comparisonResults.length}
{" "}compared developers.
</p>
</div>
<div className="winner-score-display">
<strong>{winner.score.total}</strong>
<span>OUT OF 100</span>
</div>
</section>
<section className="compare-ranking-section">
<div className="compare-section-heading">
<div>
<span className="eyebrow">RESULTS</span>
<h2>All Developer Rankings</h2>
<p>Dashboard selections and manual entries, ranked together.</p>
</div>
<span className="candidate-count">
{comparisonResults.length} developers analyzed
</span>
</div>
<div className="compare-submit-area combined-report-actions">
<div>
<strong>Download the final candidate report</strong>
<small>One concise PDF with rankings, key GitHub metrics and score breakdowns for all
{comparisonResults.length} candidates.</small>
</div>
<button type="button" onClick={generateCombinedReport}>
<FileDown size={17} /> Download all {comparisonResults.length} reports as one PDF
</button>
</div>
<div className="professional-comparison-grid">
{comparisonResults.map((person, index) => {
const level = getCandidateLevel(person.score.total);
return (
<article
className={`panel professional-comparison-card ${
index === 0 ? "professional-top-card" : ""
}`}
key={person.profile.login}
>
<div className="professional-card-top">
<span className={`professional-rank rank-${index + 1}`}>
{index === 0 ? "★ RANK 1" : `RANK ${index + 1}`}
</span>
{index === 0 && (
<span className="best-match-label">TOP CANDIDATE</span>
)}
</div>
<div className="professional-profile">
<Avatar
src={person.profile.avatar_url}
name={person.profile.login}
/>
<div>
<h3>{person.profile.name || person.profile.login}</h3>
<a
href={person.profile.html_url}
target="_blank"
rel="noreferrer"
>
@{person.profile.login}
</a>
</div>
</div>
<div className="candidate-level-display">
<span>Candidate level</span>
<strong className={`level-${level.toLowerCase()}`}>
{level}
</strong>
</div>
<div className="professional-score">
<div>
<span>DEVPULSE SCORE</span>
<strong>{person.score.total}<small>/100</small></strong>
</div>
<div className="professional-score-track">
<div style={{ width: `${person.score.total}%` }} />
</div>
</div>
<div className="professional-metrics">
<div>
<GitBranch size={16} />
<span>Repositories</span>
<strong>{formatNumber(person.profile.public_repos)}</strong>
</div>
<div>
<Users size={16} />
<span>Followers</span>
<strong>{formatNumber(person.profile.followers)}</strong>
</div>
<div>
<Star size={16} />
<span>Total stars</span>
<strong>{formatNumber(person.score.totalStars)}</strong>
</div>
<div>
<GitFork size={16} />
<span>Total forks</span>
<strong>{formatNumber(person.score.totalForks)}</strong>
</div>
<div>
<Activity size={16} />
<span>Recent events</span>
<strong>{person.events.length}</strong>
</div>
<div>
<UsersRound size={16} />
<span>Collaboration</span>
<strong>{person.score.collaborationEvents}</strong>
</div>
</div>
<div className="professional-score-breakdown">
<h4>Score breakdown</h4>
{[
["Repository", person.score.repoScore],
["Community", person.score.communityScore],
["Activity", person.score.activityScore],
["Collaboration", person.score.collaborationScore]
].map(([label, value]) => (
<div className="professional-breakdown-row" key={label}>
<span>{label}</span>
<strong>{value}/25</strong>
</div>
))}
</div>
<button
type="button"
className="secondary-button"
onClick={() =>
generateDeveloperReport(
person,
index + 1,
comparisonResults.length
)
}
>
<FileDown size={16} /> Download PDF Report
</button>
</article>
);
})}
</div>
</section>
<section className="panel shortlist-selection-panel">
<div className="compare-section-heading">
<div>
<span className="eyebrow">CANDIDATE SHORTLIST</span>
<h2>Save Top Candidates</h2>
<p>Choose how many highest-ranked developers you want to save.</p>
</div>
<Trophy size={25} />
</div>
<div className="shortlist-selection-controls">
<div className="shortlist-count-field">
<label htmlFor="selectedTopCount">
Number of candidates to save
</label>
<input
id="selectedTopCount"
type="number"
min="1"
max={comparisonResults.length}
value={selectedTopCount}
onChange={(e) =>
setSelectedTopCount(
e.target.value === "" ? "" : Number(e.target.value)
)
}
/>
<small>
Maximum available: {comparisonResults.length} candidates
</small>
</div>
<button
type="button"
className="save-candidates-button"
disabled={
!Number.isInteger(Number(selectedTopCount)) ||
Number(selectedTopCount) < 1 ||
Number(selectedTopCount) > comparisonResults.length
}
onClick={handleSaveTopCandidates}
>
<Save size={17} /> Save Top Candidates
</button>
</div>
</section>
</>
)}
<section className="panel saved-candidates-panel">
<div className="compare-section-heading">
<div>
<span className="eyebrow">YOUR SHORTLIST</span>
<h2>Saved Candidates</h2>
<p>Saved candidates are also displayed on the Leaderboard page.</p>
</div>
<span className="candidate-count">
{rankedSavedCandidates.length} saved
</span>
</div>
{rankedSavedCandidates.length === 0 ? (
<EmptyState message="No saved candidates yet. Compare developers and save your top
performers." />
) : (
<>
<div className="saved-candidates-list">
{rankedSavedCandidates.map((person, index) => {
const level = getCandidateLevel(person.score?.total || 0);
return (
<div className="saved-candidate-row" key={person.profile.login}>
<div className="leaderboard-rank">
{index === 0 ? " " : index === 1 ? " " : index === 2 ? " " : `#${index + 1}`}
</div>
<Avatar
src={person.profile.avatar_url}
name={person.profile.login}
size="small"
/>
<div className="saved-candidate-info">
<strong>{person.profile.name || person.profile.login}</strong>
<a href={person.profile.html_url} target="_blank" rel="noreferrer">
@{person.profile.login}
</a>
</div>
<div className="saved-candidate-details">
<span>Repositories: {person.repositories}</span>
<span>Recent events: {person.events}</span>
<span>Saved: {formatDate(person.savedAt)}</span>
</div>
<div className="saved-candidate-level">
<span>LEVEL</span>
<strong className={`level-${level.toLowerCase()}`}>
{level}
</strong>
</div>
<div className="saved-candidate-score">
<strong>{person.score.total}</strong>
<span>/100</span>
</div>
<button
type="button"
className="icon-button remove-button"
onClick={() => handleRemoveSavedCandidate(person.profile.login)}
aria-label={`Remove ${person.profile.login}`}
>
<X size={17} />
</button>
</div>
);
})}
</div>
<button
type="button"
className="danger-button"
onClick={handleClearSavedCandidates}
>
<X size={16} /> Clear saved candidates
</button>
</>
)}
</section>
<p className="compare-disclaimer">
<AlertCircle size={15} />
DevPulse scores and candidate levels are experimental indicators
based on public GitHub data. They do not prove coding ability or
determine hiring suitability.
</p>
</div>
);
};
// Leaderboard
const renderLeaderboard = () => {
const combined = new Map();
rankedSavedCandidates.forEach((item) => {
combined.set(item.profile.login.toLowerCase(), {
...item,
source: "Saved candidate"
});
});
comparisonResults.forEach((item, index) => {
const key = item.profile.login.toLowerCase();
const existing = combined.get(key);
combined.set(key, {
...item,
repositories: item.repositories?.length ?? item.repositories ?? 0,
events: item.events?.length ?? item.events ?? 0,
source: "Comparison",
comparisonRank: index + 1,
savedAt: existing?.savedAt || item.savedAt
});
});
const allLeaderboardEntries = [...combined.values()].sort(
(a, b) => (b.score?.total || 0) - (a.score?.total || 0)
);
return (
<>
<section className="page-intro">
<h2>Developer leaderboard</h2>
<p>
Developers analyzed through the comparison process and saved as
candidates, ranked by their DevPulse score.
</p>
</section>
<div className="panel">
<div className="panel-heading">
<div>
<h3>Developer rankings</h3>
<p>{allLeaderboardEntries.length} developers ranked</p>
</div>
<Trophy size={20} />
</div>
<div className="combined-report-actions">
<div>
<strong>Download all leaderboard reports</strong>
<small>
One PDF with rankings, key GitHub metrics and score breakdowns
for all {allLeaderboardEntries.length} listed candidates.
</small>
</div>
<button
type="button"
className="secondary-button"
onClick={() =>
generateCombinedReport(
allLeaderboardEntries,
"DevPulse_Leaderboard_All_Reports"
)
}
disabled={allLeaderboardEntries.length === 0}
>
<FileDown size={17} />
Download All Reports (PDF)
</button>
</div>
{allLeaderboardEntries.length === 0 ? (
<EmptyState message="No candidates yet. Analyze developers in the Compare section and save
candidates to see them ranked here." />
) : (
<div className="leaderboard-list">
{allLeaderboardEntries.map((item, index) => {
const level = getCandidateLevel(item.score.total);
return (
<div className="leaderboard-row" key={item.profile.login}>
<div className="leaderboard-rank">
{index < 3 ? [" ", " ", " "][index] : `#${index + 1}`}
</div>
<Avatar
src={item.profile.avatar_url}
name={item.profile.login}
size="small"
/>
<div className="leaderboard-developer">
<strong>{item.profile.name || item.profile.login}</strong>
<span>@{item.profile.login}</span>
</div>
<div className="leaderboard-metrics">
<span><Users size={14} />{formatNumber(item.profile.followers)}</span>
<span><GitBranch size={14} />{item.repositories ?? 0}</span>
<span><Star size={14} />{formatNumber(item.score.totalStars)}</span>
</div>
<div className="saved-candidate-level">
<span>LEVEL</span>
<strong className={`level-${level.toLowerCase()}`}>
{level}
</strong>
</div>
<div className="leaderboard-score">
<strong>{item.score.total}</strong>
<span>/100</span>
</div>
<button
type="button"
className="icon-button"
title="Generate PDF report"
aria-label={`Generate report for ${item.profile.login}`}
onClick={() =>
generateDeveloperReport(
item,
index + 1,
allLeaderboardEntries.length
)
}
>
<FileDown size={17} />
</button>
</div>
);
})}
</div>
)}
</div>
<p className="note">
Candidate levels and DevPulse scores are experimental indicators
based on public GitHub profile, repository and recent event data.
They do not measure actual coding ability or professional skill.
</p>
</>
);
};
// Settings
const renderSettings = () => (
<>
<section className="page-intro">
<h2>Settings</h2>
<p>Customize your DevPulse workspace and account preferences.</p>
</section>
<div className="settings-layout">
<div className="settings-card">
<h3><Palette size={17} /> Appearance</h3>
<p className="settings-description">
Choose how DevPulse looks on your device.
</p>
<div className="settings-field">
<label>Theme</label>
<select
value={settings.theme}
onChange={(e) => updateSetting("theme", e.target.value)}
>
<option value="dark">Dark theme</option>
<option value="light">Light theme</option>
</select>
</div>
<div className="settings-field">
<label>Font family</label>
<select
value={settings.fontFamily}
onChange={(e) => updateSetting("fontFamily", e.target.value)}
>
<option value="DM Sans">DM Sans</option>
<option value="Arial">Arial</option>
<option value="Georgia">Georgia</option>
<option value="Verdana">Verdana</option>
</select>
</div>
<div className="settings-field">
<label>Font size</label>
<select
value={settings.fontSize}
onChange={(e) => updateSetting("fontSize", e.target.value)}
>
<option value="small">Small</option>
<option value="medium">Medium</option>
<option value="large">Large</option>
</select>
</div>
<div className="settings-row">
<div>
<strong>Compact layout</strong>
<p>Reduce spacing in cards and panels.</p>
</div>
<input
type="checkbox"
checked={settings.compact}
onChange={(e) => updateSetting("compact", e.target.checked)}
/>
</div>
<div className="success-notice">
<Save size={15} />
Your preferences are saved automatically in this browser.
</div>
</div>
<div className="settings-card">
<h3><Lock size={17} /> Account information</h3>
<p className="settings-description">Your verified DevPulse account.</p>
<div className="settings-row">
<div>
<strong>Email</strong>
<p>{loggedInUser?.email}</p>
</div>
<span className="verification-badge">
<CheckCircle2 size={13} /> Email verified
</span>
</div>
<button
className="secondary-button"
type="button"
onClick={() => setActivePage("Profile")}
>
Edit profile
</button>
<div className="settings-divider"></div>

<h3><Lock size={17} /> Change Password</h3>

<p className="settings-description">
  Update your account password securely.
</p>

<form onSubmit={handleChangePassword}>
  <div className="registration-field">
    <label htmlFor="current-password">Current password</label>
    <input
      id="current-password"
      type="password"
      value={currentPassword}
      onChange={(e) => setCurrentPassword(e.target.value)}
      placeholder="Enter current password"
      required
    />
  </div>

  <div className="registration-field">
    <label htmlFor="change-new-password">New password</label>
    <input
      id="change-new-password"
      type="password"
      value={changeNewPassword}
      onChange={(e) => setChangeNewPassword(e.target.value)}
      placeholder="Enter new password"
      minLength={10}
      required
    />
  </div>

  <div className="registration-field">
    <label htmlFor="confirm-change-password">Confirm new password</label>
    <input
      id="confirm-change-password"
      type="password"
      value={confirmChangePassword}
      onChange={(e) => setConfirmChangePassword(e.target.value)}
      placeholder="Confirm new password"
      minLength={10}
      required
    />
  </div>

  <button
    className="primary-button"
    type="submit"
    disabled={passwordLoading}
  >
    {passwordLoading ? "Changing password..." : "Change Password"}
  </button>

  {passwordMessage && (
    <p className="note" role="status">
      {passwordMessage}
    </p>
  )}
</form>
<div className="settings-divider"></div>

<h3><Activity size={17} /> Account Activity History</h3>

<p className="settings-description">
View your recent account activity and security events.
</p>

<button
  type="button"
  className="secondary-button"
  onClick={loadAccountActivity}
  disabled={activityLoading}
>
  {activityLoading ? "Loading activity..." : "Refresh Activity"}
</button>

{activityError && (
  <p className="note" role="alert">{activityError}</p>
)}

{!activityLoading && !activityError && accountActivities.length === 0 && (
  <p className="note">No account activity found.</p>
)}

<div className="account-activity-list">
  {accountActivities.map((activity) => {
    const type = activity.activityType;

    const statusClass = type.includes("FAILED")
      ? "activity-failed"
      : type.includes("SUCCESS") || type === "REGISTRATION_COMPLETED"
      ? "activity-success"
      : "activity-info";

    return (
      <div className="settings-row" key={activity.id}>
        <div>
          <strong className={statusClass}>
            {type.replaceAll("_", " ")}
          </strong>
          <p>{activity.description}</p>
          <small>
            {new Date(activity.createdAt).toLocaleString()}
          </small>
        </div>
      </div>
    );
  })}
</div>

<p className="note">
Your account is protected with backend session authentication.
</p>
<div className="settings-divider"></div>

<h3 style={{ color: "#dc2626" }}>
  <Lock size={17} /> Delete Account
</h3>

<p className="settings-description">
  Permanently delete your DevPulse account and associated account data.
  This action cannot be undone.
</p>

{!deleteAccountOpen ? (
  <button
    type="button"
    className="delete-account-button"
    onClick={() => setDeleteAccountOpen(true)}
  >
    <Lock size={16} />
    Delete Account
  </button>
) : (
  <form onSubmit={handleDeleteAccount} className="delete-account-form">
    <div className="registration-field">
      <label htmlFor="delete-account-password">
        Enter your current password
      </label>
      <input
        id="delete-account-password"
        type="password"
        value={deleteAccountPassword}
        onChange={(e) => setDeleteAccountPassword(e.target.value)}
        placeholder="Enter your password"
        required
      />
    </div>

    <label className="delete-account-confirm">
      <input
        type="checkbox"
        checked={deleteAccountConfirmed}
        onChange={(e) => setDeleteAccountConfirmed(e.target.checked)}
      />
      I understand this action is permanent.
    </label>

    <div className="delete-account-actions">
      <button
        type="submit"
        className="delete-account-button"
        disabled={deleteAccountLoading || !deleteAccountConfirmed}
      >
        {deleteAccountLoading ? "Deleting..." : "Permanently Delete Account"}
      </button>

      <button
        type="button"
        className="secondary-button"
        onClick={() => {
          setDeleteAccountOpen(false);
          setDeleteAccountPassword("");
          setDeleteAccountConfirmed(false);
          setDeleteAccountMessage("");
        }}
      >
        Cancel
      </button>
    </div>

    {deleteAccountMessage && (
      <p className="note" role="alert">{deleteAccountMessage}</p>
    )}
  </form>
)}
</div>
</div>
</>
);
// Profile page
const renderProfile = () => (
<>
<section className="page-intro">
<h2>Your profile</h2>
<p>Manage your personal information and profile photo.</p>
</section>
<form className="panel profile-edit-panel" onSubmit={handleSaveProfile}>
<div className="profile-edit-header">
<div>
<h3>Personal information</h3>
<p>Update the details associated with your DevPulse account.</p>
</div>
<div className="profile-edit-avatar">
{profileForm.photo ? (
<img src={profileForm.photo} alt="Your profile" />
) : (
<span>
{(loggedInUser?.email || "U").charAt(0).toUpperCase()}
</span>
)}
</div>
</div>
<div className="profile-photo-field">
<label htmlFor="profile-photo">Profile photo (optional)</label>
<input
id="profile-photo"
type="file"
accept="image/*"
onChange={handleProfilePhoto}
/>
<small>Maximum image size: 2 MB.</small>
{profileForm.photo && (
<button
type="button"
className="registration-back-button"
onClick={() => updateProfileField("photo", "")}
>
Remove profile photo
</button>
)}
</div>
<div className="profile-form-grid">
<div className="registration-field">
<label htmlFor="profile-name">Full name</label>
<input
id="profile-name"
value={profileForm.name}
onChange={(e) => updateProfileField("name", e.target.value)}
placeholder="Enter your full name"
/>
</div>
<div className="registration-field">
<label htmlFor="profile-email">Verified email</label>
<input
id="profile-email"
type="email"
value={loggedInUser?.email || ""}
readOnly
disabled
/>
<small>Email is your account identity and cannot be changed here.</small>
</div>
<div className="registration-field">
<label htmlFor="profile-phone">Phone number (optional)</label>
<input
id="profile-phone"
type="tel"
value={profileForm.phone}
onChange={(e) => updateProfileField("phone", e.target.value)}
placeholder="Enter phone number"
/>
</div>
<div className="registration-field">
<label htmlFor="profile-address">Address</label>
<input
id="profile-address"
value={profileForm.address}
onChange={(e) => updateProfileField("address", e.target.value)}
placeholder="Street address"
/>
</div>
<div className="registration-field">
<label htmlFor="profile-city">City</label>
<input
id="profile-city"
value={profileForm.city}
onChange={(e) => updateProfileField("city", e.target.value)}
placeholder="City"
/>
</div>
<div className="registration-field">
<label htmlFor="profile-state">State</label>
<input
id="profile-state"
value={profileForm.state}
onChange={(e) => updateProfileField("state", e.target.value)}
placeholder="State"
/>
</div>
<div className="registration-field">
<label htmlFor="profile-postal">Postal code</label>
<input
id="profile-postal"
value={profileForm.postalCode}
onChange={(e) => updateProfileField("postalCode", e.target.value)}
placeholder="Postal code"
/>
</div>
<div className="registration-field">
<label htmlFor="profile-country">Country</label>
<input
id="profile-country"
value={profileForm.country}
onChange={(e) => updateProfileField("country", e.target.value)}
placeholder="Country"
/>
</div>
</div>
<div className="profile-save-actions">
<button
type="button"
className="secondary-button"
onClick={() => setActivePage("Overview")}
>
Cancel
</button>
<button className="registration-submit" type="submit">
<Save size={17} /> Save profile
</button>
</div>
</form>
</>
);
const renderPage = () => {
switch (activePage) {
case "Developers":
return renderDevelopers();
case "Repositories":
return renderRepositories();
case "Activity":
return renderActivity();
case "Compare":
return renderCompare();
case "Leaderboard":
return renderLeaderboard();
case "Settings":
return renderSettings();
case "Profile":
return renderProfile();
default:
return renderOverview();
}
};
if (!loggedInUser) {
return renderAuthentication();
}
return (
<div className="app-shell">
{mobileMenuOpen && (
<button
className="sidebar-overlay"
onClick={() => setMobileMenuOpen(false)}
aria-label="Close navigation"
/>
)}
<aside className={`sidebar ${mobileMenuOpen ? "sidebar-open" : ""}`}>
<div className="brand">
<div className="brand-icon"><Activity size={23} /></div>
<div>
<strong>DevPulse</strong>
<span>Developer Intelligence</span>
</div>
</div>
<div className="nav-label">WORKSPACE</div>
<nav className="navigation">
{navigation.map(({ name, icon: Icon }) => (
<button
key={name}
className={`nav-item ${activePage === name ? "active" : ""}`}
onClick={() => {
setActivePage(name);
setMobileMenuOpen(false);
}}
>
<Icon size={18} />
<span>{name}</span>
{activePage === name && <span className="active-indicator" />}
</button>
))}
</nav>
<div className="sidebar-bottom">
<button
type="button"
className="nav-item logout-nav-item"
style={{ color: "#f87171", marginBottom: "12px" }}
onClick={handleLogout}
title="Log out of DevPulse"
>
<LogOut size={18} />
<span>Log out</span>
</button>
<button
type="button"
className="sidebar-user-profile"
onClick={() => {
setActivePage("Profile");
setMobileMenuOpen(false);
}}
title="Open your profile"
>
<div className="sidebar-user-avatar">
{loggedInUser?.profile?.photo ? (
<img src={loggedInUser.profile.photo} alt="Profile" />
) : (
(loggedInUser?.email || "U").charAt(0).toUpperCase()
)}
</div>
<div className="sidebar-user-details">
<strong>{loggedInUser?.profile?.name || "My Profile"}</strong>
<span>{loggedInUser?.email}</span>
<small>View and edit profile</small>
</div>
</button>
<div className="backend-status">
<span className={`status-dot ${backendOnline ? "online" : "offline"}`} />
<span>
{backendOnline ? "Backend connected" : "Backend disconnected"}
</span>
</div>
<small>DevPulse · GitHub Analytics</small>
</div>
</aside>
<main className="main-content">
<header className="topbar">
<button
className="icon-button mobile-menu-button"
onClick={() => setMobileMenuOpen(true)}
aria-label="Open menu"
>
<Menu size={21} />
</button>
<div className="topbar-title">
<h1>{activePage}</h1>
<p>{pageDescriptions[activePage] || ""}</p>
</div>
<div className="topbar-right">
<span className="topbar-status">
<span className={`status-dot ${backendOnline ? "online" : "offline"}`} />
{backendOnline ? "API Online" : "API Offline"}
</span>
<a
className="github-link"
href="https://github.com"
target="_blank"
rel="noreferrer"
aria-label="Visit GitHub"
>
<Code2 size={18} />
</a>
</div>
</header>
<section className="page-content">
{error && (
<ErrorMessage onClose={() => setError("")}>
{error}
</ErrorMessage>
)}
{loading &&
["Overview", "Developers", "Repositories", "Activity"].includes(activePage)
? <LoadingState />
: renderPage()}
</section>
<footer className="app-footer">
<span>DevPulse</span>
<span>GitHub Developer Intelligence Platform</span>
<span>Built with React & Spring Boot</span>
</footer>
</main>
</div>
);
}
export default App;
