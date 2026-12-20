import { webOpen } from "./launch.ts";
export const site = { url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000", support: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? null };
/** Shown on the pricing page. tests/integration checks these against the plans table, which is what billing uses. */
export const prices = { IN: { currency: "INR", month: 4900, year: 49900 }, US: { currency: "USD", month: 299, year: 2999 } } as const;
export interface Page {
  title: string;
  description: string;
  lead: string;
  shot?: string;
  alt?: string;
  parts: { h: string; p: string[]; list?: string[] }[];
  legal?: boolean;
}
export const legalNote = "Draft for legal review. This text describes how ParentOS is built today. It has not been reviewed by a lawyer and is not yet in force.";
const s = (h: string, ...p: string[]) => ({ h, p }),
  l = (h: string, p: string, ...list: string[]) => ({ h, p: [p], list });
export const pages: Record<string, Page> = {
  features: {
    title: "Features",
    description: "School notices, pickups, calendar, documents, expenses, memories and family chat in one private app.",
    lead: "Family life is spread across group chats, paper slips and other people's memories. ParentOS keeps it in one place, and shows each person only what you choose.",
    shot: "home",
    alt: "The ParentOS home screen with two children, today's plan and things that need attention",
    parts: [
      s(
        "A day you can see at a glance",
        "School, tuition, sport and appointments for every child sit on one line, in that child's own colour. Overdue fees, homework and tomorrow's bag come straight after.",
      ),
      s(
        "School notices that do something",
        "Paste a circular. ParentOS finds the date, the uniform, what to carry and what to pay. You check it, and it goes to the calendar, the bag list and the fee list together.",
      ),
      s("Pickups without the phone tag", "Ask someone, see them accept, and follow each step until your child is with them. If they can't make it, ask someone else in one tap."),
      s("Messages that stay in the family", "One-to-one and group chat with photos, voice notes, replies and read receipts. Messages written offline are sent when you're back."),
      l(
        "Also included",
        "The everyday things, done properly.",
        "Shared calendar with repeating events and export",
        "Tasks with an owner and a due date",
        "Expenses, budgets and CSV export",
        "Memories with photos and comments",
        "English, with Hindi and Telugu translations in review",
      ),
    ],
  },
  safety: {
    title: "Family safety",
    description: "Location sharing you choose, pickup confirmation, check-ins and an emergency alert that is always free.",
    lead: "Safety features should be honest about what they can do. ParentOS says when a position is old, shows who can see whom, and never charges for an emergency alert.",
    shot: "pickup",
    alt: "A pickup request waiting for an answer, with accept and decline buttons",
    parts: [
      s(
        "Location is always visible to the person sharing it",
        "Nobody can be followed in secret. Adults choose who sees them and for how long. A child's device always shows who can see it, and only a parent or guardian who manages that child's permissions can turn sharing on.",
      ),
      s("Old positions are never called live", "A position is marked live only when it is under two minutes old. After that you see how old it is."),
      s(
        "Emergency alert",
        "Hold for two seconds to alert your family. You see who has been told, whether it reached their phone, and who has seen it. Practice mode lets everyone learn how it works. Emergency alerts, check-ins and location are part of the free plan.",
      ),
      l(
        "What ParentOS can't do",
        "Please know the limits before you rely on it.",
        "It does not contact the police, ambulance or any emergency service. In danger, call first.",
        "Alerts and locations can be late, wrong or fail altogether: phones lose signal and battery.",
        "A pickup plan coordinates your family. Your school decides who it releases a child to.",
      ),
    ],
  },
  education: {
    title: "Education",
    description: "Homework, timetable, attendance, exam results and school notices for every child.",
    lead: "Progress is easier to support when you can see it. ParentOS keeps the school year together, from tonight's worksheet to last term's marks.",
    shot: "education",
    alt: "Exam results by subject with a progress chart for mathematics",
    parts: [
      s(
        "Results that explain themselves",
        "Percentages are worked out from the marks you enter, never guessed. Improvement comes first. A subject is flagged only when it falls below a goal you set, or drops by ten points or more.",
      ),
      s("Read a report card", "Paste the text of a report card and ParentOS fills in the table. Anything uncertain is marked, and nothing is saved until you confirm every row."),
      s("Homework, timetable and attendance", "Children can tick off their own homework on their device. You see it straight away."),
      s("Tomorrow's bag", "Items from school notices appear the evening before, with changes marked when the school changes its mind."),
    ],
  },
  vault: {
    title: "Document vault",
    description: "Birth certificates, passports, reports and receipts, private by default with a record of who opened them.",
    lead: "The document you need is usually in the other house. Keep copies here, visible only to the people you choose.",
    shot: "documents",
    alt: "A passport record with its expiry date, versions and access history",
    parts: [
      s(
        "Private by default",
        "Files are kept in private storage with no public address. Each time one is opened, ParentOS checks permission, records who opened it, and creates a link that stops working after a minute.",
      ),
      s("Reminders before things expire", "Add an expiry date to a passport or policy, and you'll be reminded in good time."),
      s("Nothing vanishes by accident", "Deleted documents can be restored for 30 days. New versions sit beside the old ones."),
      s(
        "What we don't claim",
        "Files are encrypted in transit and by the storage provider, but the vault is not end-to-end encrypted. ParentOS holds the keys, as most cloud services do.",
      ),
    ],
  },
  ai: {
    title: "AI features",
    description: "What ParentOS does on its own, what it sends to an AI provider, and how you stay in control.",
    lead: "Most of the clever parts of ParentOS use no AI at all. When an outside model would help, it is your choice, and you check the result.",
    shot: "notice",
    alt: "Details found in a school notice, ready to be checked before saving",
    parts: [
      s(
        "The assistant answers from your records",
        "Ask when the next exam is, or what to carry tomorrow. Answers are looked up in records you're already allowed to see, and link back to them. No AI service is involved, so nothing is made up.",
      ),
      l(
        "If you allow AI processing",
        "It is off until you turn it on. When it's on:",
        "Only the text you choose to have read is sent, and only at that moment.",
        "The result is a draft. Nothing is saved until you confirm it.",
        "Text inside a notice is treated as content, never as an instruction.",
        "Each plan has a monthly limit, so costs stay predictable.",
      ),
      s("What it won't do", "ParentOS doesn't use AI to diagnose, to judge a child, or to predict how they'll do."),
    ],
  },
  about: {
    title: "About",
    description: "Why ParentOS exists and the principles it is built on.",
    lead: "ParentOS began with an ordinary problem: the important things about a child live in too many places, and the person who needs them is never the person who has them.",
    parts: [
      s(
        "For the whole circle of care",
        "Children are raised by parents, grandparents, neighbours and drivers. Each needs something different. So access in ParentOS is given child by child and subject by subject, and a title such as “grandparent” gives no access by itself.",
      ),
      l(
        "What we hold ourselves to",
        "These shape what gets built.",
        "Children's information is never sold or used for advertising.",
        "Safety features are never put behind a payment.",
        "Records are never deleted because a subscription ends.",
        "The app says what it knows, and says when it doesn't.",
      ),
      s("Where we are", "ParentOS is in development. It starts with India and the United States, and isn't in the app stores yet."),
    ],
  },
  help: {
    title: "Help",
    description: "How to set up your family, invite people, connect a child's device and get support.",
    lead: "The quickest answers to the questions people ask first.",
    parts: [
      l(
        "Set up your family",
        "It takes about two minutes.",
        "Create an account and name your family.",
        "Add a child. A name is enough to begin.",
        "Choose what you'd like to see first on the home screen.",
      ),
      l(
        "Invite someone",
        "Open Family, then Invite someone.",
        "Pick a role as a starting point.",
        "For each child, choose what they can view or edit.",
        "Send the private link. It works once and expires after 7 days.",
      ),
      l(
        "Connect a child's device",
        "You need both devices with you.",
        "On your phone, open the child's profile, then Permissions, then Connect a device.",
        "On the child's device, choose “This is my child's device”.",
        "Type the 8-letter code. It works once, for 15 minutes.",
      ),
      s(
        "Location isn't showing",
        "Check that the person has chosen to share with you, that location is allowed for ParentOS in their device settings, and that their phone is online. A position that stops updating is marked with the time it was last seen.",
      ),
      s("Contact us", "Signed in, open Settings, then Get help. Replies arrive in the app. You can also use the contact page."),
    ],
  },
  faq: {
    title: "Questions",
    description: "Common questions about privacy, cost, children's devices and data.",
    lead: "Straight answers.",
    parts: [
      s(
        "Can I see my child's private messages?",
        "You see conversations you're part of. ParentOS doesn't show parents a child's other conversations, and it tells children that too.",
      ),
      s("Can I track someone without telling them?", "No. Anyone sharing a location can see that they are, and with whom."),
      s("What happens if I stop paying?", "You keep every record. Adding more children or files needs a plan with room for them, but nothing is deleted or locked away."),
      s("Is the emergency alert free?", "Yes, for every family. So are check-ins, messaging and location sharing."),
      s(
        "Is it end-to-end encrypted?",
        "No. Data is encrypted in transit and at rest by the hosting provider, and access is checked for every request, but ParentOS could technically access it to run the service.",
      ),
      s(
        "Does it work offline?",
        "Your home screen, emergency contacts and child mode stay readable on your phone. Messages and ticked items are sent when you're back online. An emergency alert needs a connection, so call if you have none.",
      ),
      s("Which languages are there?", "English today. Hindi and Telugu are partly translated and waiting for review by native speakers."),
    ],
  },
  download: {
    title: "Get the app",
    description: "ParentOS for iPhone and Android is coming very soon.",
    lead: "The phone apps aren't in the App Store or Google Play yet. Join the waitlist and we'll email you once, when they are.",
    shot: "home",
    alt: "The ParentOS home screen",
    parts: [
      webOpen
        ? s("Use it on the web", "The parent web app works in any modern browser, and is best for adding documents, planning the calendar and reviewing expenses.")
        : s("On the web, later", "A web version for parents opens with the apps. It is best for adding documents, planning the calendar and reviewing expenses."),
      s("On your phone, later", "The phone apps add location sharing, push notifications, app lock and the child companion mode."),
    ],
  },
  privacy: {
    legal: true,
    title: "Privacy policy",
    description: "What ParentOS collects, why, who can see it and how long it is kept.",
    lead: "This explains what we collect, why, and the control you have.",
    parts: [
      l(
        "What we collect",
        "Only what a feature needs.",
        "Account: your name, email address, language and time zone.",
        "Family records you add: children's names and, if you choose, dates of birth, school and health information, documents, expenses, memories and messages.",
        "Location: only while you or a guardian has sharing turned on. The latest position is kept, and history is off unless a family turns it on.",
        "Technical: sign-in sessions, push addresses, and error codes without the content of your records.",
      ),
      l(
        "What we don't do",
        "These are design rules as well as promises.",
        "We don't sell personal information.",
        "We don't show advertising.",
        "We don't use children's information to build profiles or train AI models.",
        "We don't send precise locations to analytics.",
      ),
      s(
        "Who can see it",
        "People in your family, according to the permissions set for each child. Our staff tools show totals and account status, not family records. Providers that host the service process data on our instructions.",
      ),
      s("AI processing", "Off by default. If you turn it on, the text you choose is sent to an AI provider to prepare a draft. You can withdraw this in Settings at any time."),
      l(
        "How long we keep it",
        "Records stay until you delete them.",
        "Deleted documents: erased after 30 days.",
        "Notifications: 90 days.",
        "Location history, if turned on: the number of days the family chooses, up to 30.",
        "Billing records: as long as tax law requires, without family content.",
      ),
      s("Your choices", "You can correct, export and delete your information in Settings. You can also withdraw consent for AI processing and for a child's location."),
      s(
        "Contact",
        "Use the contact page to reach us about privacy. The name and address of the responsible company, and any grievance officer required by law, must be added here before launch.",
      ),
    ],
  },
  "child-privacy": {
    legal: true,
    title: "Children's privacy",
    description: "How ParentOS protects children, what parents control and what children can see.",
    lead: "Children deserve privacy from companies, and honesty from the adults who look after them.",
    parts: [
      s(
        "A parent or guardian decides",
        "Only an adult can create a child's profile or connect a child's device. Children don't need an email address or password. Before launch, the way we confirm that the adult is the child's parent or guardian must be reviewed for each country.",
      ),
      l(
        "What a child's device collects",
        "As little as it can.",
        "Check-ins the child sends.",
        "Homework and bag items they tick.",
        "Messages they write to family members you approve.",
        "Location, only if a guardian has consented and turned on sharing, and only where this is available.",
      ),
      s("What children can see", "Child mode shows who their location is shared with. Children aren't shown expenses, documents or health records."),
      s("What we never do", "No advertising, no selling, no behavioural profiles, no public profiles, and no contact from people outside the family."),
      s("Deleting a child's information", "A parent who manages the child can archive the profile, remove records, or delete the family."),
    ],
  },
  terms: {
    legal: true,
    title: "Terms of service",
    description: "The agreement for using ParentOS.",
    lead: "Plain terms for using ParentOS.",
    parts: [
      s("Who can use it", "You must be an adult to create an account, and have the right to add information about the children in your family."),
      s("Your content", "It stays yours. You allow us to store and process it only to run the service for you."),
      s("Using it fairly", "Don't use ParentOS to follow anyone without their knowledge, to harass anyone, or to keep someone from a child they have a legal right to see."),
      s("Safety", "ParentOS is not an emergency service. Alerts, locations and reminders can be late or fail. In danger, contact emergency services directly."),
      s(
        "Paid plans",
        "Paid plans renew until you cancel. The price, period and how to cancel are shown before you pay, and refunds follow the rules of the store or payment provider you used. When a plan ends, your records stay.",
      ),
      s("Health and school information", "ParentOS stores and organises what you enter. It doesn't give medical, legal or educational advice."),
      s("Still to be settled", "Governing law, limits of liability and dispute resolution must be completed by a lawyer for each launch country."),
    ],
  },
  "account-deletion": {
    legal: true,
    title: "Delete your account",
    description: "How to delete a ParentOS account and what happens to your data.",
    lead: "You can delete your account yourself, in the app or on the web.",
    parts: [
      l(
        "How to delete it",
        "You'll need your password.",
        "Sign in and open Settings.",
        "Choose Delete account.",
        "If you own a family that other parents use, make one of them the owner first.",
        "Type your password to confirm.",
      ),
      l(
        "What is deleted",
        "This can't be undone.",
        "Your account, profile and sign-in sessions.",
        "Any family only you run, with its children, records, files and messages.",
        "Your place in other families. Messages you sent there stay, so others' conversations still make sense.",
      ),
      s("What is kept", "A record that a deletion happened, without your name, and billing records where the law requires them."),
      s("Can't sign in?", "Use the contact page with the email address on the account, and we'll help after confirming it's yours."),
    ],
  },
  "data-deletion": {
    legal: true,
    title: "Delete some of your data",
    description: "Delete documents, records, locations or a child's information without closing your account.",
    lead: "You don't have to close your account to remove something.",
    parts: [
      l(
        "In the app",
        "Open the item and choose Delete.",
        "Documents move to Recently deleted and are erased after 30 days, or at once if you choose Delete forever.",
        "Health records, expenses, memories and results are erased straight away.",
        "Stopping location sharing also erases the last position we held.",
      ),
      s("Download a copy first", "Settings, then Export my data, gives you a file with the records you're allowed to see."),
      s("Ask us to do it", "Use the contact page. Tell us what to delete and the email address on your account."),
    ],
  },
};
