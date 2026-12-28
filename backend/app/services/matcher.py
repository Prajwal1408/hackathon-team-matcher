from ..models import Profile


COMPLEMENTARY_PAIRS = {
    frozenset(("frontend", "backend")),
    frozenset(("frontend", "machine learning")),
    frozenset(("frontend", "data engineer")),
    frozenset(("frontend", "product designer")),
    frozenset(("backend", "product designer")),
    frozenset(("backend", "machine learning")),
    frozenset(("backend", "data engineer")),
    frozenset(("full stack", "product designer")),
    frozenset(("full stack", "machine learning")),
}


def _normalized_role(role: str) -> str:
    return role.strip().lower()


def score_candidate(requester: Profile, candidate: Profile) -> dict:
    requester_role = _normalized_role(requester.role_desired)
    candidate_role = _normalized_role(candidate.role_desired)
    complementary_role = (
        requester_role != candidate_role
        and frozenset((requester_role, candidate_role)) in COMPLEMENTARY_PAIRS
    )
    role_score = 40 if complementary_role else (24 if requester_role != candidate_role else 0)

    requester_skills = set(requester.skills_json or [])
    candidate_skills = set(candidate.skills_json or [])
    overlapping_skills = sorted(requester_skills & candidate_skills)
    shared_score = min(len(overlapping_skills), 5) * 4
    distinct_candidate_skills = candidate_skills - requester_skills
    diversity_score = min(len(distinct_candidate_skills), 5) * 4
    skill_score = shared_score + diversity_score

    timezone_score = (
        10
        if requester.timezone.strip().casefold() == candidate.timezone.strip().casefold()
        else 0
    )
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
