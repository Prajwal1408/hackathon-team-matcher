from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from ..constants import normalize_role, normalize_skill, normalize_timezone
from ..models import Profile


COMPLEMENTARY_PAIRS = {
    frozenset(("frontend developer", "backend developer")),
    frozenset(("frontend developer", "ai/ml engineer")),
    frozenset(("frontend developer", "ui/ux designer")),
    frozenset(("frontend developer", "product / pitch")),
    frozenset(("backend developer", "ui/ux designer")),
    frozenset(("backend developer", "ai/ml engineer")),
    frozenset(("backend developer", "devops engineer")),
    frozenset(("backend developer", "product / pitch")),
    frozenset(("full-stack developer", "ui/ux designer")),
    frozenset(("full-stack developer", "ai/ml engineer")),
    frozenset(("full-stack developer", "devops engineer")),
    frozenset(("full-stack developer", "product / pitch")),
    frozenset(("ai/ml engineer", "ui/ux designer")),
    frozenset(("ai/ml engineer", "devops engineer")),
    frozenset(("ai/ml engineer", "product / pitch")),
    frozenset(("devops engineer", "product / pitch")),
}


def _normalized_role(role: str) -> str:
    return normalize_role(role).casefold()


def _timezone_offset(timezone_name: str, at: datetime) -> float | None:
    normalized = normalize_timezone(timezone_name)
    try:
        offset = at.astimezone(ZoneInfo(normalized)).utcoffset()
    except (ZoneInfoNotFoundError, ValueError):
        return None
    return offset.total_seconds() / 3600 if offset is not None else None


def score_candidate(requester: Profile, candidate: Profile) -> dict:
    requester_role = _normalized_role(requester.role_desired)
    candidate_role = _normalized_role(candidate.role_desired)
    complementary_role = (
        requester_role != candidate_role
        and frozenset((requester_role, candidate_role)) in COMPLEMENTARY_PAIRS
    )
    role_score = 40 if complementary_role else (24 if requester_role != candidate_role else 0)

    requester_skills = {normalize_skill(skill) for skill in requester.skills_json or []}
    candidate_skills = {normalize_skill(skill) for skill in candidate.skills_json or []}
    overlapping_skills = sorted(requester_skills & candidate_skills)
    shared_score = min(len(overlapping_skills), 5) * 4
    distinct_candidate_skills = candidate_skills - requester_skills
    diversity_score = min(len(distinct_candidate_skills), 5) * 4
    skill_score = shared_score + diversity_score

    scoring_time = datetime.now(timezone.utc)
    requester_offset = _timezone_offset(requester.timezone, scoring_time)
    candidate_offset = _timezone_offset(candidate.timezone, scoring_time)
    timezone_difference = (
        abs(requester_offset - candidate_offset)
        if requester_offset is not None and candidate_offset is not None
        else 12
    )
    timezone_score = round(10 * (1 - min(timezone_difference, 12) / 12))
    hours_difference = abs(requester.availability_hours - candidate.availability_hours)
    hours_score = round(10 * (1 - min(hours_difference, 40) / 40))
    availability_score = timezone_score + hours_score
    score = max(0, min(100, role_score + skill_score + availability_score))

    reasons = []
    if complementary_role:
        reasons.append(f"{candidate.role_desired} complements your {requester.role_desired} role")
    elif overlapping_skills:
        reasons.append(f"You share {', '.join(overlapping_skills[:2])}")
    if distinct_candidate_skills:
        reasons.append(f"brings {', '.join(sorted(distinct_candidate_skills)[:2])}")
    if timezone_score:
        reasons.append("same timezone")
    reason = "; ".join(reasons) or "A potential teammate with a different perspective"
    return {
        "score": score,
        "role_score": role_score,
        "skill_score": skill_score,
        "availability_score": availability_score,
        "overlapping_skills": overlapping_skills,
        "missing_skills_filled": sorted(distinct_candidate_skills),
        "complementary_role": complementary_role,
        "reason": reason,
    }


def rank_candidates(requester: Profile, profiles: list[Profile]) -> list[dict]:
    ranked = []
    for candidate in profiles:
        if candidate.id == requester.id or candidate.event_id != requester.event_id:
            continue
        ranked.append(
            {
                "profile": candidate,
                **score_candidate(requester, candidate),
            }
        )
    ranked.sort(key=lambda result: (-result["score"], result["profile"].id))
    return ranked
