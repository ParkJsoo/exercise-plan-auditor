"""Recognize explicit source notation before the model handles the remaining fields."""

from collections.abc import Callable
from decimal import Decimal
import re

from .rules import EQUIPMENT_TERMS


NUMBER = r"(?<![\d.,])([+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)"
UNIT_LABELS = {
    "밀리초": "ms", "ms": "ms",
    "초": "s", "s": "s", "sec": "s", "second": "s", "seconds": "s",
    "분": "min", "min": "min", "minute": "min", "minutes": "min",
    "시간": "h", "h": "h", "hour": "h", "hours": "h",
}
UNIT_ALTERNATIVES = "|".join(sorted(UNIT_LABELS, key=len, reverse=True))
TIME = rf"{NUMBER}\s*({UNIT_ALTERNATIVES})(?![a-zA-Z0-9])"
TIME_QUOTE = re.compile(TIME, re.IGNORECASE)
COUNT_QUOTE = re.compile(NUMBER + r"\s*(?:회|번|차례)")
KOREAN_COUNT = re.compile(r"(?<![가-힣])(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:회|번|차례)")
COUNT_VALUES = {name: i for i, name in enumerate("한 두 세 네 다섯 여섯 일곱 여덟 아홉 열".split(), 1)}
PHASES = {"준비": "warmup", "준비운동": "warmup", "본운동": "main",
          "정리": "cooldown", "정리운동": "cooldown", "명시 휴식": "rest", "휴식": "rest"}
PHASE = "|".join(sorted(PHASES, key=len, reverse=True))
FIXED = re.compile(
    rf"(?P<phase>{PHASE})\s*(?:(?P<duration>{TIME})|(?P<unitless>{NUMBER})(?=\s*[,;.]))",
    re.IGNORECASE,
)
INTERVAL = re.compile(
    rf"(?:운동\s*(?P<work_after>{TIME})|(?P<work_before>{TIME})\s*운동)\s*(?:,|와|과|·)\s*"
    rf"(?:휴식\s*(?P<rest_after>{TIME})|(?P<rest_before>{TIME})\s*휴식)"
    rf"\s*(?:를|을)?\s*(?P<count>{NUMBER})\s*회\s*반복", re.IGNORECASE,
)
NO_REST_INTERVAL = re.compile(
    rf"인터벌(?:은|는)?\s*[:：]?\s*(?:운동\s*)?(?P<work_after>{TIME})\s*(?:운동)?(?:을|를)?\s*"
    rf"(?P<count>{NUMBER})\s*회(?:만)?\s*(?:반복|실시|진행|한다|하고)(?:한다|하고|한\s*뒤)?"
    r"[, ]*\s*(?P<no_rest>휴식\s*없이|쉬지\s*않고)\s*(?:끝낸다|마친다|다음\s*단계로\s*넘어간다)"
    r"(?=[ \t]*(?:[.!;。\n]|$))",
    re.IGNORECASE,
)
FINAL_ROUND = r"(?:마지막|최종)\s*(?:세트|운동|반복|구간|회차)(?:의|가|을|를)?\s*(?:뒤|후|직후|마친\s*뒤|끝난\s*뒤)"
FINAL_REST = re.compile(
    r"(?:마지막|최종)\s*휴식(?:은|을|도)?\s*(?P<setting>"
    r"(?:(?:(?:포함|생략)\s*(?:할지|하는지|여부)|여부)\s*)?미정(?:이다|임)?|"
    r"(?:포함|생략|제외)하지\s*않(?:는다|음|다)|"
    r"(?:포함|생략|제외)(?:한다|함)?|불포함)(?=\s*(?:$|[,.!?;。]))"
)
FINAL_REST_ACTION = re.compile(
    rf"{FINAL_ROUND}(?:에는|에|엔)?\s*(?:바로\s*)?(?P<setting>쉬지\s*않(?:는다|음|다)"
    r"|쉬지\s*않고\s*(?:바로\s*)?정리(?:운동)?(?:를)?\s*(?:한다|시작한다)"
    r"|휴식(?:은|이)?\s*없(?:다|음)|쉰다|휴식(?:을)?\s*(?:한다|취한다))(?=[ \t]*(?:$|[.!;。\n]))",
)
WEEKLY_COUNT = re.compile(rf"주(?:간)?\s*(?P<count>{NUMBER})\s*회")
WEEK_SCOPE = (
    r"(?<![가-힣])(?:주간|주당|매주|주\s*(?=전체|합계|총|누적)|"
    r"(?:이번|한|다음|해당)\s*주|일주일|1\s*주일|7\s*일간"
    r"|월요일\s*(?:부터|[~–-])\s*일요일)|\b(?:weekly|per\s+week|each\s+week)\b"
)
WEEK_FREQUENCY = re.compile(rf"(?:(?:{WEEK_SCOPE})|주)(?:에|는|에는)?\s*{NUMBER}\s*회", re.IGNORECASE)
SESSION_TOTAL = re.compile(
    rf"(?:한 세션|세션\s*(?:전체(?:\s*시간)?|합계)|"
    rf"(?:^|(?<=[.!?。]))\s*전체(?:\s*세션)?(?:\s*시간)?)"
    rf"(?:은|는)?\s*(?P<duration>{TIME})", re.IGNORECASE,
)
SESSION_TOTAL_HINT = re.compile(
    r"세션|전체|합계|총|합치|합쳐|합해|합산|소요|걸리|시간|회당|매회|매번|한\s*(?:번|회)"
    r"|\b(?:session|total|duration|elapsed)\b", re.IGNORECASE,
)
SESSION_TOTAL_LABEL = re.compile(
    r"세션|전체|합계|총|합치|합쳐|합해|합산|소요|회당|매회|매번|한\s*(?:번|회)|"
    r"\b(?:session|total|duration|elapsed)\b", re.IGNORECASE,
)
SESSION_AMOUNT_SCOPE = re.compile(
    rf"(?P<session>세션|회당|매회|매번|한\s*(?:번|회))|(?P<weekly>{WEEK_SCOPE})"
    rf"|(?:{PHASE})(?=\s|[은는의만에이가을를])",
    re.IGNORECASE,
)
ALL_PHASES_TOTAL = re.compile(
    r"준비(?:운동)?\s*(?:·|와|및)\s*본운동\s*(?:·|과|및)\s*정리(?:운동)?"
    r"\s*(?:전체|합계|총)\s*(?:시간)?(?:은|는)?\s*$",
)
WEEKLY_TOTAL = re.compile(
    rf"(?:{WEEK_SCOPE})\s*(?:전체|합계|총)(?:\s*시간)?(?:은|는)?\s*(?P<duration>{TIME})", re.IGNORECASE,
)
ACTIVITY_TERM = r"자전거\s+타기|자전거|걷기|달리기|러닝|조깅|로잉|수영"
ACTIVITY_MENTION = re.compile(rf"(?:{ACTIVITY_TERM})(?=\s|으로|로|도|[은는을를이와과.,;:!?。]|$)")
OTHER_ACTIVITY_STATEMENT = re.compile(
    r"(?:본운동|운동\s*종류|활동|종목)(?:\s*[:：]\s*[가-힣]"
    r"|(?:은|는)\s+[가-힣\s]+(?:을|를|으로|로)\s*(?:한다|진행한다|실시한다))",
)
SCHEDULE_ACTIVITY = re.compile(
    rf"(?:매?{WEEKLY_COUNT.pattern}(?:은|는)?\s+|(?:운동\s*종류|활동\s*종류|종목)\s*[:：]\s*)"
    rf"(?:(?:가볍게|편안하게|천천히|빠르게|느리게)\s+)?"
    rf"(?P<activity>(?:(?P<modifier>[가-힣]+)\s+)?(?:{ACTIVITY_TERM}))"
    r"(?:(?:을|를)?\s*(?:한다|실시한다|진행한다)|(?:이다|로\s*한다))?"
    r"(?=\s*(?:[.!?;。\n]|$))",
)
EQUIPMENT_NAME = "|".join(re.escape(term) for term in sorted(EQUIPMENT_TERMS, key=len, reverse=True))
EQUIPMENT_TOKEN = re.compile(EQUIPMENT_NAME, re.IGNORECASE)
EQUIPMENT_MENTION = re.compile(
    rf"(?<![\w-])(?:{EQUIPMENT_NAME})(?![a-zA-Z0-9_-])"
    r"|필요|필수|장비|예시|예를\s*들|가정|실제로는|맨몸|대안|선택|챙긴|가져[온올]|사용한다"
    r"|지난\s*(?:주|달|번)|이전|과거|다음\s*(?:주|달|번)|추후|나중에|다른\s*(?:계획|세션|주)",
    re.IGNORECASE,
)
EQUIPMENT_LIST = rf"(?:{EQUIPMENT_NAME})(?:\s*(?:,|·|와|과|및)\s*(?:{EQUIPMENT_NAME}))*"
REQUIRED_EQUIPMENT = re.compile(
    rf"(?:(?:필요|필수)\s*장비\s*[:：]\s*(?P<label>{EQUIPMENT_LIST})"
    rf"|(?P<subject>{EQUIPMENT_LIST})(?:이|가|은|는)?\s*필요(?:하다|합니다|함)?)"
    r"(?=[ \t]*(?:[.!;。\n]|$))",
    re.IGNORECASE,
)
CAP = re.compile(
    rf"(?:(?:상한은?|최대)\s*(?P<before>{TIME})|(?P<after>{TIME})\s*(?:까지|이내))",
    re.IGNORECASE,
)
MINIMUM = re.compile(rf"(?:최소\s*(?P<before>{NUMBER})\s*회|(?P<after>{NUMBER})\s*회\s*이상)")
MAXIMUM = re.compile(rf"(?:최대\s*(?P<before>{NUMBER})\s*회|(?P<after>{NUMBER})\s*회\s*이하)")
SENTENCE_END = re.compile(r"\.(?!\d)|[!?;。\n]")
CLAUSE_END = re.compile(r"\.(?!\d)|[!?;。\n]|(?<!\d),|,(?!\d)")
CONTRAST = re.compile(r"아니(?:라|다|고|며)|아님|않(?:는다|음|다)|대신|또는")
QUALIFIED_POINT = re.compile(r"\s*(?:이하|이상|미만|초과|까지|이내|정도|내외|부터|사이|~|–)")
TOTAL_LABEL = re.compile(r"합계|총\s*$|누적|모두\s*합[쳐해]|합치면")
TOTAL_LIMIT = re.compile(r"목표|상한|하한|최대|최소|제한")
WEEKLY_OR_SESSION_SCOPE = re.compile(rf"(?P<weekly>{WEEK_SCOPE})|세션|회당|매회|매번|한\s*번|{PHASE}", re.IGNORECASE)
INTENSITIES = (
    (re.compile(
        rf"(?P<scale>(?:자체|개인|사용자\s*정의)\s*(?:강도\s*)?척도)(?:는|의|에서)?\s*[:：]?\s*"
        rf"(?:범위(?:는|가)?\s*)?(?P<lower>{NUMBER})\s*점?\s*(?:~|∼|–|—|부터|-)\s*(?P<upper>{NUMBER})\s*점?"
        rf"\s*(?:까지)?\s*(?:이며|이고|에서|[.,;])?\s*(?:본운동\s*)?(?:설정|기록|강도|수치|값|점수)(?:은|는|로)?\s*"
        rf"(?P<num>{NUMBER})\s*점(?:이다|입니다|으로\s*적었다)?(?=[ \t]*(?:$|[.!;。\n]))",
    ), "custom_scale"),
    (re.compile(rf"(?P<basis>HRmax|HRR|심박수)(?:의)?\s*(?P<num>{NUMBER})\s*%", re.IGNORECASE),
     "percent"),
    (re.compile(
        rf"(?P<scale>Borg\s*CR10|Borg\s*RPE\s*6[-–]20|0[-–]10)\s*(?:척도(?:에서|로)?)?\s*(?P<num>{NUMBER})",
        re.IGNORECASE,
    ), "scale"),
    (re.compile(rf"\bRPE\s*(?P<num>{NUMBER})", re.IGNORECASE), "rpe"),
    (re.compile(r"가볍게|편안하게|편안한 강도|편한 강도|힘들지 않게"), "qualitative"),
)


def decimal_token(token: str) -> Decimal:
    return Decimal(token.replace(",", "").replace("−", "-"))


def number(text: str) -> int | float:
    value = decimal_token(text)
    return int(value) if value == value.to_integral_value() else float(value)


def known(text: str, span: tuple[int, int], value, source: str = "plan_text") -> dict:
    start, end = span
    quote = text[start:end]
    occurrence = 0
    position = text.find(quote)
    while position < start:
        occurrence += 1
        position = text.find(quote, position + 1)
    return {
        "status": "known", "value": value,
        "evidence": [{"source_id": source, "quote": quote, "occurrence": occurrence}],
    }


def missing() -> dict:
    return {"status": "missing", "value": None}


def time_value(text: str) -> dict:
    match = TIME_QUOTE.fullmatch(text)
    return {"value": number(match[1]), "unit": UNIT_LABELS.get(match[2].lower(), match[2])}


def statement(text: str, match: re.Match, separator: re.Pattern = SENTENCE_END) -> tuple[str, str]:
    start = 0
    for boundary in separator.finditer(text, 0, match.start()):
        start = boundary.end()
    boundary = separator.search(text, match.end())
    return text[start:match.start()], text[match.end():boundary.start() if boundary else len(text)]


def session_cap(left: str, right: str) -> bool:
    scope = left + right
    whole_session = re.search(r"전체|모두\s*포함|준비와\s*정리까지", scope)
    if re.search(r"주간|매주|하루|(?:본운동|준비(?:운동)?|정리(?:운동)?|휴식)(?:은|는|만|에만)", scope):
        return False
    if re.search(r"본운동|준비운동|정리운동|휴식", scope) and not whole_session:
        return False
    return bool(whole_session or re.search(r"세션|매회|매번|한\s*번에", scope))


def weekly_limit(left: str, right: str) -> bool:
    scope = left + right
    return bool(re.search(r"주간|매주|같은\s*주|이\s*주|주(?=\s*\d|\s)", scope)) and not re.search(
        r"인터벌|세션\s*내|세션당", scope,
    )


def exact_value(left: str, right: str) -> bool:
    return not re.search(r"(?:최대|최소|약)\s*$", left) and not QUALIFIED_POINT.match(right)


def possible_weekly_total(text: str) -> bool:
    # A weekly occurrence count alone does not declare a weekly time.
    return bool(
        re.search(WEEK_SCOPE, WEEKLY_COUNT.sub("", text), re.IGNORECASE)
        or next(weekly_amount_spans(text), None)
    )


def declared_total_point(left: str, right: str) -> bool:
    return exact_value(left, right) and not (
        TOTAL_LIMIT.search(left + right) or re.match(r"\s*(?:씩|인가|일까|인지|일지)", right)
    )


def weekly_amount_spans(text: str):
    """Yield time literals whose local scope is weekly, even if the model quoted only the amount."""
    for amount in TIME_QUOTE.finditer(text):
        left, right = statement(text, amount, CLAUSE_END)
        prefix = WEEKLY_COUNT.sub("", left)
        local_scope = list(WEEKLY_OR_SESSION_SCOPE.finditer(prefix))
        if not declared_total_point(prefix, right) or CONTRAST.search(prefix + right):
            continue
        if local_scope and local_scope[-1]["weekly"]:
            yield amount
        elif re.match(rf"\s*\(\s*(?:{WEEK_SCOPE})\s*(?:전체|합계)?\s*\)", right, re.IGNORECASE):
            yield amount
        elif not local_scope and TOTAL_LABEL.search(prefix):
            sentence_left, _ = statement(text, amount)
            frequency = WEEK_FREQUENCY.search(sentence_left)
            if frequency and not TIME_QUOTE.search(sentence_left, frequency.end()):
                yield amount


def session_amount_spans(text: str):
    """Yield amounts carrying a session total label or an explicit elapsed-time predicate."""
    weekly = {amount.span() for amount in weekly_amount_spans(text)}
    for amount in TIME_QUOTE.finditer(text):
        left, right = statement(text, amount, CLAUSE_END)
        prefix = TIME_QUOTE.split(left)[-1]
        scope = list(SESSION_AMOUNT_SCOPE.finditer(prefix))
        phase_total = ALL_PHASES_TOTAL.search(prefix)
        if (
            amount.span() in weekly or (scope and not (scope[-1]["session"] or phase_total and not scope[-1]["weekly"]))
            or not declared_total_point(prefix, right) or CONTRAST.search(prefix + right)
        ):
            continue
        if SESSION_TOTAL_LABEL.search(prefix) or re.match(r"\s*(?:이|가)?\s*(?:걸린다|걸림|소요된다)", right):
            yield amount


def scheduled_activity(text: str) -> dict | None:
    matches = list(SCHEDULE_ACTIVITY.finditer(text))
    if len(matches) != 1:
        return None
    match = matches[0]
    left, _ = statement(text, match)
    outside = text[:match.start()] + " " + text[match.end():]
    if (
        not re.fullmatch(r"\s*(?:[가-힣]+에\s+)?", left)
        or re.search(r"미정|예정\s*없|제외|금지|불가|검토|후보|취소", match[0])
        or (match["modifier"] or "").endswith(("게", "히", "없이", "처럼"))
        or ACTIVITY_MENTION.search(outside) or OTHER_ACTIVITY_STATEMENT.search(outside)
    ):
        return None
    return known(text, match.span("activity"), [match["activity"]])


def required_equipment(text: str) -> dict | None:
    declarations = []
    for match in REQUIRED_EQUIPMENT.finditer(text):
        left, right = statement(text, match)
        if not left.strip() and not right.strip():
            declarations.append(match)
    if not declarations:
        return None
    if any(
        not any(declaration.start() <= mention.start() < declaration.end() for declaration in declarations)
        for mention in EQUIPMENT_MENTION.finditer(text)
    ):
        return None
    names = {}
    evidence = []
    for declaration in declarations:
        previous_count = len(names)
        for match in EQUIPMENT_TOKEN.finditer(declaration["label"] or declaration["subject"]):
            names.setdefault(match[0].casefold(), match[0])
        if len(names) > previous_count:
            evidence.append(known(text, declaration.span(), None)["evidence"][0])
    return {"status": "known", "value": list(names.values()), "evidence": evidence}


def unique_measure(
    text, pattern, convert, source, *groups, scope_check: Callable[[str, str], bool] | None = None,
):
    matches = []
    for match in pattern.finditer(text):
        left, right = statement(text, match)
        if (scope_check is None or scope_check(left, right)) and not CONTRAST.search(left + right):
            matches.append(match)
    if not matches:
        return None
    found = [
        (match, convert(next(match[group] for group in groups if match[group] is not None)))
        for match in matches
    ]
    first, amount = found[0]
    if all(value == amount for _, value in found):
        return known(text, first.span(), amount, source)
    entries = [known(text, match.span(), value, source) for match, value in found]
    return {
        "status": "ambiguous", "value": None, "reason": "같은 항목의 값이 여러 가지로 명시되어 있습니다.",
        "evidence": [quote for entry in entries for quote in entry["evidence"]],
    }


def final_rest(text: str) -> dict | None:
    matches = sorted(
        [*FINAL_REST.finditer(text), *FINAL_REST_ACTION.finditer(text)], key=lambda match: match.start(),
    )
    if not matches:
        return None if re.search(rf"(?:마지막|최종)\s*휴식|{FINAL_ROUND}", text) else missing()
    if any(
        not any(match.start() <= reference.start() < match.end() for match in matches)
        for reference in re.finditer(rf"(?:마지막|최종)\s*휴식|{FINAL_ROUND}", text)
    ):
        return None
    detail = matches[0]

    def included(match):
        state = match["setting"]
        if "미정" in state:
            return None
        if match.re is FINAL_REST_ACTION:
            return "않" not in state and "없" not in state
        return state in ("포함", "포함한다", "포함함") or state.startswith(("생략하지", "제외하지"))

    value = included(detail)
    if any(included(other) != value for other in matches[1:]):
        return {
            "status": "ambiguous", "value": None, "reason": "마지막 휴식 포함 여부가 여러 가지로 쓰였습니다.",
            "evidence": [known(text, item.span(), None)["evidence"][0] for item in matches],
        }
    if value is None:
        result = known(text, detail.span(), None)
        return {**result, "status": "unknown", "reason": "최종 휴식의 포함 여부가 미정입니다."}
    return known(text, detail.span(), value)


def exact_stages(text: str) -> dict | None:
    intervals = [*INTERVAL.finditer(text), *NO_REST_INTERVAL.finditer(text)]
    if len(intervals) > 1:
        return None
    interval = intervals[0] if intervals else None
    if interval is None and re.search(r"반복|인터벌", text):
        return None
    stages = []
    for match in FIXED.finditer(text):
        if interval and interval.start() <= match.start() < interval.end():
            continue
        left, right = statement(text, match)
        if not exact_value(left, right) or re.match(r"\s*(?:아니|아님|대신|또는)", right):
            return None
        duration = match["duration"]
        datum = known(text, match.span(), time_value(duration) if duration else None)
        if duration is None:
            datum.update(status="ambiguous", reason="단계 시간의 단위가 명시되지 않았습니다.")
        stages.append((match.span(), {"kind": "fixed", "phase": PHASES[match["phase"]], "duration_ms": datum}))
    if interval:
        last = final_rest(text)
        if last is None:
            return None
        if interval.re is NO_REST_INTERVAL:
            if number(interval["count"]) != 1 or last["status"] != "missing":
                return None
            work = "work_after"
            rest = {"status": "not_applicable", "value": None, "reason": "한 번의 운동만 하고 휴식 없이 끝납니다."}
            last = known(text, interval.span("no_rest"), False)
        else:
            work = "work_after" if interval["work_after"] is not None else "work_before"
            rest_group = "rest_after" if interval["rest_after"] is not None else "rest_before"
            rest = known(text, interval.span(rest_group), time_value(interval[rest_group]))
        stages.append((interval.span(), {"kind": "interval", "phase": "main", "interval": {
            "repeats": known(text, interval.span(), number(interval["count"])),
            "work_ms": known(text, interval.span(work), time_value(interval[work])),
            "rest_ms": rest,
            "includes_final_rest": last,
        }}))
    phases = [stage["phase"] for _, stage in stages]
    if any(phases.count(phase) != 1 for phase in ("warmup", "main", "cooldown")):
        return None
    covered = [span for span, _ in stages]
    covered.extend(match.span("duration") for pattern in (SESSION_TOTAL, WEEKLY_TOTAL) for match in pattern.finditer(text))
    if any(not any(start <= value.start() and value.end() <= end for start, end in covered)
           for value in TIME_QUOTE.finditer(text)):
        return None
    stages.sort(key=lambda entry: entry[0])
    return known(text, (stages[0][0][0], stages[-1][0][1]), [stage for _, stage in stages])


def exact_intensity(text: str) -> dict | None:
    found = []
    for pattern, kind in INTENSITIES:
        for match in pattern.finditer(text):
            start, end = match.span()
            if any(start < other_end and other_start < end for (other_start, other_end), _ in found):
                continue
            left, right = statement(text, match, CLAUSE_END if kind == "qualitative" else SENTENCE_END)
            if not exact_value(left, right) or CONTRAST.search(left + right) or re.search(r"준비|정리", left + right):
                continue
            if kind == "qualitative":
                _, sentence_tail = statement(text, match)
                if not re.search(r"강도|본운동|진행|걷는다|달린다|운동한다", left + right + match[0]):
                    continue
                if re.search(r"(?:,|[·])\s*(?:또는|아니면|아니라|대신|보통은|평소에는|다른\s*날)", sentence_tail):
                    continue
            if kind == "percent":
                basis = {"hrmax": "hrmax_percent", "hrr": "hrr_percent"}.get(match["basis"].lower(), "unspecified")
                value = {"kind": basis, "value": number(match["num"]), "unit": "%"}
            elif kind == "qualitative":
                value = {"kind": kind, "value": match[0], "unit": None}
            else:
                value = {"kind": "rpe", "value": number(match["num"]), "unit": "rpe"}
                if kind in {"scale", "custom_scale"}:
                    value["scale_name"] = match["scale"]
                if kind == "custom_scale":
                    value.update(lower=number(match["lower"]), upper=number(match["upper"]))
            found.append(((start, end), value))
    if len(found) == 1:
        span, value = found[0]
        return known(text, span, value)
    return None


def explicit_fields(constraint: str, plan: str) -> dict[tuple[str, ...], dict]:
    cap = unique_measure(constraint, CAP, time_value, "constraint_text", "before", "after", scope_check=session_cap)
    minimum = unique_measure(constraint, MINIMUM, number, "constraint_text", "before", "after", scope_check=weekly_limit)
    maximum = unique_measure(constraint, MAXIMUM, number, "constraint_text", "before", "after", scope_check=weekly_limit)
    frequency = unique_measure(plan, WEEKLY_COUNT, number, "plan_text", "count", scope_check=exact_value)
    session = unique_measure(plan, SESSION_TOTAL, time_value, "plan_text", "duration", scope_check=declared_total_point)
    weekly = unique_measure(plan, WEEKLY_TOTAL, time_value, "plan_text", "duration", scope_check=declared_total_point)
    if weekly is None and not possible_weekly_total(plan):
        weekly = missing()
    stages = exact_stages(plan)
    if session is None and stages is not None and not SESSION_TOTAL_HINT.search(TIME_QUOTE.sub("", plan)):
        session = missing()
    intensity = exact_intensity(plan)
    facts = {
        ("constraints", "max_session_elapsed_ms"): cap,
        ("constraints", "min_occurrences_per_week"): minimum,
        ("constraints", "max_occurrences_per_week"): maximum,
        ("plan", "occurrences_per_week"): frequency,
        ("plan", "declared_weekly_elapsed_ms"): weekly,
        ("plan", "session", "declared_elapsed_ms"): session,
        ("plan", "session", "stages"): stages,
        ("plan", "session", "intensity"): intensity,
        ("plan", "session", "activities"): scheduled_activity(plan),
    }
    return {path: value for path, value in facts.items() if value is not None}
