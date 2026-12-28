SUPPORTED_PLATFORMS = [
    "Unstop",
    "Devfolio",
    "Hack2skill",
    "Reskilll",
    "HackIndia",
    "Commudle",
    "Devpost",
    "HackerEarth",
    "Major League Hacking (MLH)",
    "AngelHack",
    "Taikai",
    "HeroX",
    "DoraHacks",
    "ETHGlobal",
    "lablab.ai",
    "Kaggle",
    "Zindi",
    "Colosseum",
    "HackQuest",
    "Encode Club",
    "StackUp",
    "Techsnap",
    "Hackathon Radar",
    "Luma",
    "Eventbrite",
    "Hackalist",
    "Other",
]

SUPPORTED_ROLES = [
    "Frontend Developer",
    "Backend Developer",
    "Full-Stack Developer",
    "AI/ML Engineer",
    "UI/UX Designer",
    "DevOps Engineer",
    "Product / Pitch",
]

ROLE_ALIASES = {
    "frontend": "Frontend Developer",
    "front end": "Frontend Developer",
    "front-end": "Frontend Developer",
    "frontend developer": "Frontend Developer",
    "backend": "Backend Developer",
    "back end": "Backend Developer",
    "back-end": "Backend Developer",
    "backend developer": "Backend Developer",
    "full stack": "Full-Stack Developer",
    "fullstack": "Full-Stack Developer",
    "full-stack": "Full-Stack Developer",
    "full stack developer": "Full-Stack Developer",
    "machine learning": "AI/ML Engineer",
    "machine learning engineer": "AI/ML Engineer",
    "ml": "AI/ML Engineer",
    "ai/ml": "AI/ML Engineer",
    "ai/ml engineer": "AI/ML Engineer",
    "product designer": "UI/UX Designer",
    "ux designer": "UI/UX Designer",
    "ui designer": "UI/UX Designer",
    "ui/ux": "UI/UX Designer",
    "ui/ux designer": "UI/UX Designer",
    "devops": "DevOps Engineer",
    "product": "Product / Pitch",
    "pitch": "Product / Pitch",
    "product/pitch": "Product / Pitch",
}

SUPPORTED_TIMEZONES = [
    "UTC",
    "Asia/Kolkata",
    "Asia/Dubai",
    "Asia/Singapore",
    "Asia/Tokyo",
    "Europe/London",
    "Europe/Berlin",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "Australia/Sydney",
]

TIMEZONE_ALIASES = {
    "ist": "Asia/Kolkata",
    "utc": "UTC",
    "gmt": "UTC",
}

SKILL_SUGGESTIONS = [
    "python",
    "react",
    "javascript",
    "typescript",
    "node.js",
    "fastapi",
    "sql",
    "postgresql",
    "machine learning",
    "pytorch",
    "figma",
    "ui/ux",
    "devops",
    "docker",
    "cloud",
    "product",
    "pitching",
]

SKILL_ALIASES = {
    "reactjs": "react",
    "react.js": "react",
    "js": "javascript",
    "nodejs": "node.js",
    "node.js": "node.js",
    "py": "python",
    "ml": "machine learning",
    "postgres": "postgresql",
    "ux": "ui/ux",
    "ui ux": "ui/ux",
}


def normalize_role(role: str) -> str:
    stripped = role.strip()
    return ROLE_ALIASES.get(stripped.casefold(), stripped)


def normalize_timezone(timezone: str) -> str:
    stripped = timezone.strip()
    return TIMEZONE_ALIASES.get(stripped.casefold(), stripped)


def normalize_skill(skill: str) -> str:
    normalized = " ".join(skill.strip().casefold().split())
    return SKILL_ALIASES.get(normalized, normalized)
