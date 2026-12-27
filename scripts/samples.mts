import { type Brand, DEFAULT_BRAND } from "../lib/brand";

/** A full brand to try the engine with. */
const CLOUDSWIFT: Brand = {
  companyName: "CloudSwift",
  website: "https://oncloudswift.com",
  supportEmail: "hello.in@oncloudswift.com",
  phone: "+91 98455 70066",
  tagline: "Microsoft CSP Partner · Azure Expert MSP",
  audience: "Business owners, CFOs, CIOs and IT managers at mid-sized companies in the UAE and India",
  regions: "UAE (Dubai, Abu Dhabi, Sharjah) and India",
  voice:
    "Senior engineer talking to a business owner: plain, specific and practical. Confident without hype. Short sentences. Explains the 'so what' for the business in money, time or risk.",
  services: [
    "Microsoft licensing (CSP): Microsoft 365, Copilot, Dynamics 365, Azure",
    "Microsoft 365 setup, migration and security",
    "Dynamics 365 Business Central ERP implementation",
    "UAE e-invoicing readiness for ERP systems",
    "Azure managed services and cloud migration",
    "Managed IT services and IT AMC contracts",
    "Cyber security and 24/7 security monitoring",
    "AI agents, Copilot and Copilot Studio",
    "Power BI dashboards and reporting",
    "Custom software, web and mobile app development",
    "Dynamics 365 Sales CRM, including real estate CRM",
    "Construction, inventory and accounting software on Business Central",
    "SharePoint intranets and document management",
    "Microsoft Power Platform: Power Apps and Power Automate",
    "Identity and access management with Microsoft Entra ID",
    "AWS managed services and migration",
    "Google Cloud managed services",
    "Oracle Cloud managed services and migration",
    "VMware and Hyper-V private cloud",
    "Hybrid cloud, cloud storage and data replication",
    "Backup and disaster recovery",
    "Managed data centre, colocation and on-premise infrastructure",
    "Server, storage and operating system management",
    "Managed network: firewalls, SD-WAN, Wi-Fi and private WAN",
    "Managed SOC and security operations",
    "Security and infrastructure assessments, risk and compliance",
    "IT consulting, architecture and system integration",
    "AI readiness assessment and AI strategy roadmap",
    "AI customer service, sales and HR assistants",
    "Enterprise knowledge agents and enterprise AI chatbots",
    "ChatGPT Enterprise and private GPT integration",
    "Document intelligence and AI workflow automation",
    "AI MVP, AI SaaS and multi-agent system development",
    "AI model deployment, monitoring and AI infrastructure (MLOps)",
    "Website design and development",
  ],
  hashtags: ["CloudSwift"],
  bannedPhrases: [],
  feedback: [],
  facts: [
    "CloudSwift is a Microsoft CSP indirect reseller partner and an Azure Expert MSP.",
    "CloudSwift supports 450+ clients across India, the UAE and the US.",
    "CloudSwift offers a 99.97% uptime SLA and a 15-minute response on critical incidents.",
    "CloudSwift runs 24/7 operations.",
    "CloudSwift offers a free 30-minute consultation with a senior architect.",
  ],
  colors: { background: "#0b1f44", surface: "#123056", text: "#ffffff", accent: "#b5ffd7", accent2: "#bdeaff" },
  logoOnDark: "/brand/logo-dark-bg.png",
  logoOnLight: "/brand/logo-light-bg.png",
  timeZone: "Asia/Dubai",
};

const base = { ...DEFAULT_BRAND, timeZone: "Asia/Kolkata", logoOnDark: "", logoOnLight: "" };
export const BRANDS: Record<string, Brand> = {
  it: { ...CLOUDSWIFT, regions: "India (Bengaluru, Hyderabad, Chennai, Mumbai)", audience: "Business owners, CFOs and IT managers at mid-sized companies in India", timeZone: "Asia/Kolkata" },
  dental: { ...base, companyName: "Sample Dental Care", website: "https://sampledental.example", supportEmail: "care@sampledental.example", phone: "", tagline: "Family dentistry in Pune", audience: "Families and working professionals in Pune", regions: "Pune, India", voice: "A kind, straightforward dentist talking to a patient. Calm, clear, never scary.", services: ["Routine check-ups and cleaning", "Root canal treatment", "Children's dentistry", "Clear aligners and braces", "Dental implants"], hashtags: ["SampleDentalCare"], facts: ["We are open on Sundays."], colors: { background: "#0f4c5c", surface: "#17677c", text: "#ffffff", accent: "#ffb703", accent2: "#8ecae6" } },
  ca: { ...base, companyName: "Sample & Co", website: "https://sampleandco.example", supportEmail: "hello@sampleandco.example", phone: "", tagline: "Chartered accountants, Jaipur", audience: "Owners of small businesses and shops in India", regions: "Jaipur and Rajasthan, India", voice: "A patient chartered accountant explaining things to a shop owner in plain words.", services: ["GST registration and returns", "Income tax filing", "Bookkeeping and accounts", "Company registration", "Payroll and TDS"], hashtags: ["SampleAndCo"], facts: ["We work with small shops and traders."], colors: { background: "#3b0d0c", surface: "#5c1a1b", text: "#ffffff", accent: "#e4572e", accent2: "#f3c677" } },
};

type C = import("../lib/studio").Card;
export const CARDS: Record<string, C> = {
  it: { kicker: "Security alerts", headline: "Know who answers the 2 am alert", highlight: "2 am alert", sub: "An alert nobody reads until morning is not monitoring.", question: "Who gets the alert when a login looks wrong at night?", points: [{ icon: "mail", label: "Suspicious email", note: "On-call" }, { icon: "key", label: "Risky sign-in", note: "15 min" }, { icon: "phone", label: "Lost work phone", note: "Lock it" }], stat: { value: "", label: "" }, before: { title: "Office hours only", points: ["Alert waits till morning", "Nobody owns it"] }, after: { title: "Named owner", points: ["Session cut off at once", "Backup person ready"] } },
  dental: { kicker: "Healthy gums", headline: "Bleeding gums are not normal", highlight: "not normal", sub: "It is often the first sign of gum disease, and it is easy to treat early.", question: "My gums bleed when I brush. Should I worry?", points: [{ icon: "clock", label: "Brush for two minutes", note: "Twice a day" }, { icon: "check", label: "Clean between teeth", note: "Every night" }, { icon: "calendar", label: "Get a cleaning", note: "Twice a year" }], stat: { value: "", label: "" }, before: { title: "Ignoring it", points: ["Gums pull back", "Teeth feel loose"] }, after: { title: "Treating it early", points: ["One simple cleaning", "Healthy pink gums"] } },
  ca: { kicker: "GST returns", headline: "Match your bills before you file GST", highlight: "before you file", sub: "A missing supplier invoice means you pay tax you could have claimed back.", question: "Why did my input tax credit come out lower this month?", points: [{ icon: "doc", label: "Sales invoices", note: "GSTR-1" }, { icon: "cart", label: "Purchase bills", note: "GSTR-2B" }, { icon: "money", label: "Tax to pay", note: "GSTR-3B" }], stat: { value: "", label: "" }, before: { title: "Last-day filing", points: ["Bills go missing", "Credit is lost"] }, after: { title: "Weekly matching", points: ["Every bill is found", "Full credit claimed"] } },
};
