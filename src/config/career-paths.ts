// Digitika Academy: the default career paths.
//
// Paths live in the career_paths table and are edited from /admin/courses (Career paths tab).
// This list only seeds missing rows (prisma/seed.ts never overwrites one), so an admin's change
// is never reset by a deploy. It must stay free of runtime imports: the seed loads it at
// container start-up.
//
// A stage lists tracks. A track is one course, or several that are taken in order as one choice.
// need "all": every track counts towards the path certificate. "one": any single track does.
// "optional": recommended, never required. A course id that is not on sale yet is shown as
// opening soon, and the path cannot be completed until its required courses are on sale.

import type { CareerPathData } from '../lib/career-paths';

export const DEFAULT_CAREER_PATHS: CareerPathData[] = [
  {
    id: 'software-developer',
    slug: 'software-developer',
    name: 'Software Developer',
    tagline: 'From your first line of code to shipped products',
    description:
      'Start with programming basics, choose the kind of apps you want to build, then learn to ship and run them. Every week ends with something that works.',
    audience: 'School leavers, career changers and self-taught coders who want a portfolio that employers can open and try.',
    roles: ['Junior web developer', 'Android developer', 'Backend developer', 'Freelance developer'],
    color: '#10B981',
    coverImage: '/images/photos/hackathon-pairing.webp',
    stages: [
      { title: 'Get comfortable with a computer', need: 'optional', note: 'Skip this if you already use a computer every day.', tracks: [['digital-skills-launchpad']] },
      { title: 'Learn to program', need: 'all', tracks: [['code-starter']] },
      { title: 'Choose what you build', need: 'one', note: 'Pick one. You can come back for another.', tracks: [['fullstack'], ['python-django'], ['mobile-dev', 'mobile-dev-l2']] },
      { title: 'Work like a professional', need: 'optional', tracks: [['ai-dev'], ['devops']] },
    ],
  },
  {
    id: 'data',
    slug: 'data',
    name: 'Data Analyst to Data Scientist',
    tagline: 'Answer real questions with data, then predict the next one',
    description:
      'Build a base in Excel, SQL and Python, earn the analyst programme certificate, then choose dashboards, research, machine learning or data engineering.',
    audience: 'Business, finance, health, NGO and research staff, and graduates who want to work with data.',
    roles: ['Data analyst', 'BI analyst', 'Research and M&E analyst', 'Data scientist', 'Data engineer'],
    color: '#0EA5E9',
    coverImage: '/images/courses/data-analyst.webp',
    stages: [
      { title: 'Build your base', need: 'optional', note: 'Take the ones you are missing.', tracks: [['excel-advanced'], ['sql-db'], ['python-beginners']] },
      { title: 'Become an analyst', need: 'all', tracks: [['data-analyst']] },
      { title: 'Choose your tools', need: 'one', note: 'Dashboards for business, or the research branch with SPSS, Stata and R.', tracks: [['power-bi'], ['tableau'], ['research-data-analysis']] },
      { title: 'Go advanced', need: 'optional', tracks: [['advanced-analytics'], ['data-science'], ['ml-python'], ['data-engineering']] },
    ],
  },
  {
    id: 'ai-engineer',
    slug: 'ai-engineer',
    name: 'AI Engineer',
    tagline: 'Build AI that does useful work for a business',
    description:
      'Understand how AI works, learn Python, then build chatbots, document assistants and agents that are tested, safe and affordable to run.',
    audience: 'Developers, analysts and business owners who want to build with AI and not only chat with it.',
    roles: ['AI automation specialist', 'Chatbot developer', 'AI engineer'],
    color: '#8B5CF6',
    coverImage: '/images/courses/ai-fundamentals.jpg',
    stages: [
      { title: 'Understand AI and learn Python', need: 'all', tracks: [['ai-fundamentals'], ['python-beginners']] },
      { title: 'Automate real work', need: 'optional', tracks: [['ai-automation']] },
      { title: 'Build with language models', need: 'all', tracks: [['genai-llm']] },
      { title: 'Run AI in production', need: 'all', tracks: [['ai-engineering']] },
    ],
  },
  {
    id: 'it-networks',
    slug: 'it-networks',
    name: 'IT Support & Networks',
    tagline: 'Fix it, connect it, then secure it',
    description:
      'Start in IT support, add a hands-on trade such as CCTV or fibre, then move through Cisco networking to security and cloud.',
    audience: 'People who like working with equipment, and technicians who want a recognised networking certification.',
    roles: ['IT support technician', 'CCTV or fibre installer', 'Network technician', 'Junior security analyst'],
    color: '#F59E0B',
    coverImage: '/images/photos/rongo-cctv-engineer.webp',
    stages: [
      { title: 'Start in IT support', need: 'all', tracks: [['it-support-engineer']] },
      { title: 'Add a hands-on trade', need: 'optional', tracks: [['computer-repair'], ['phone-repair'], ['cctv-installation'], ['networking-mikrotik'], ['fibre-ftth']] },
      { title: 'Cisco networking', need: 'all', tracks: [['ccna-1'], ['ccna-2'], ['ccna-3']] },
      { title: 'Specialise', need: 'one', tracks: [['ccna-cert'], ['cybersec'], ['devops']] },
    ],
  },
  {
    id: 'creative',
    slug: 'creative',
    name: 'Creative & Digital Marketing',
    tagline: 'Design it, make it move, get it seen',
    description:
      'Learn design first, choose your craft, then speed up with AI. You leave with a portfolio made for real briefs.',
    audience: 'Designers, content creators, small business owners and marketers.',
    roles: ['Graphic designer', 'UI/UX designer', 'Video editor', '3D artist', 'Digital marketer'],
    color: '#EC4899',
    coverImage: '/images/courses/graphic-design.webp',
    stages: [
      { title: 'Learn to design', need: 'all', tracks: [['graphic-design']] },
      { title: 'Choose your craft', need: 'one', tracks: [['ui-ux'], ['video-editing'], ['blender-3d'], ['digital-marketing']] },
      { title: 'Create faster with AI', need: 'all', tracks: [['genai-creatives']] },
    ],
  },
  {
    id: 'digital-workplace',
    slug: 'digital-workplace',
    name: 'Digital Workplace',
    tagline: 'The computer, AI and security skills every office asks for',
    description:
      'Learn the office tools, earn ICDL, work well with a team online, keep data safe and use AI sensibly.',
    audience: 'Office staff, administrators, teachers, managers and job seekers.',
    roles: ['Office administrator', 'Executive assistant', 'Operations officer', 'Team lead'],
    color: '#9100B0',
    coverImage: '/images/courses/digital-collaboration.webp',
    stages: [
      { title: 'Start with the basics', need: 'all', tracks: [['digital-skills-launchpad']] },
      { title: 'Get certified', need: 'optional', note: 'ICDL is an international certification, earned level by level.', tracks: [['icdl-l1'], ['icdl-l2'], ['icdl-l3'], ['icdl-l4'], ['icdl-l5']] },
      { title: 'Work online, safely', need: 'all', tracks: [['digital-collaboration'], ['cyber-workplace']] },
      { title: 'Lead with AI', need: 'one', tracks: [['ai-essentials'], ['ai-business']] },
      { title: 'Handle personal data', need: 'optional', tracks: [['data-protection']] },
    ],
  },
  {
    id: 'kids-teens',
    slug: 'kids-teens',
    name: 'Kids & Teens',
    tagline: 'From first clicks to real code, ages 6 to 17',
    description:
      'Children make things from the first day: stories, games, robots and websites. Each course has an age range, so start where your child fits.',
    audience: 'Parents who want their child to create with technology and not only watch it.',
    roles: [],
    color: '#F97316',
    coverImage: '/images/courses/kids-scratch.jpg',
    stages: [
      { title: 'First steps', need: 'optional', note: 'For the youngest learners.', tracks: [['kids-techtots']] },
      { title: 'Learn to code with Scratch', need: 'all', tracks: [['kids-scratch', 'kids-scratch-l2', 'kids-scratch-l3']] },
      { title: 'Choose what to make', need: 'one', tracks: [['kids-games'], ['kids-robotics-ai'], ['kids-digital-champs'], ['kids-creator-lab']] },
      { title: 'Ready for teens', need: 'optional', tracks: [['teens-web'], ['kids-arduino'], ['code-starter']] },
    ],
  },
];
