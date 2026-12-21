import asyncio
from pathlib import Path
import edge_tts

# גבר לבנים, אישה לבנות
VOICE_BOYS = "he-IL-AvriNeural"
VOICE_GIRLS = "he-IL-HilaNeural"

# התאמת טון וקצב (אם יש שגיאות Edge TTS, אפשר לאפס pitch ל-"+0Hz")
RATE_BOYS = "+8%"
PITCH_BOYS = "+5Hz"

RATE_GIRLS = "+8%"
PITCH_GIRLS = "+8Hz"

OUT_DIR = Path(r"D:\GoogleDrive\Kids-Tasks\sounds")

LINES_BOYS = [
    "כל הכבוד! סיימת.",
    "בום! איזה אלוף!",
    "מעולה, עוד וי בכיס.",
    "עבודה נהדרת, אלוף.",
    "הצלחת! איזה קצב.",
    "בול! משימה הושלמה.",
    "איזה ביצוע! אלוף.",
    "סיימת כמו גדול.",
    "וואו, זה היה מהר!",
    "גאים בך מאוד!",
    "משימה מאחוריך, כל הכבוד.",
    "אלוף של משימות!",
    "יפה מאוד! מגיע לך.",
    "עשית את זה בענק.",
    "סיום מושלם!",
    "עוד משימה בכיס, אלוף.",
    "כל הכבוד על ההתמדה.",
    "נגמר וטוב שנגמר – מעולה.",
    "איזה דיוק, אלוף!",
    "הרווחת את זה ביושר.",
    "פצצה! סיימת.",
    "עבודה עצמאית מעולה.",
    "אלוף! עכשיו זמן פנוי.",
    "איזה כיף שסיימת.",
    "לגמרי בכיס שלך.",
    "שיא חדש! כל הכבוד.",
    "הוכחת שאפשר, אלוף.",
    "סיימת בלי לוותר.",
    "אחלה סיום, אלוף!",
    "מצוין! אפשר להמשיך.",
]

LINES_GIRLS = [
    "כל הכבוד! סיימת.",
    "בום! איזה אלופה!",
    "מעולה, עוד וי בכיס.",
    "עבודה נהדרת, אלופה.",
    "הצלחת! איזה קצב.",
    "בול! משימה הושלמה.",
    "איזה ביצוע! אלופה.",
    "סיימת כמו גדולה.",
    "וואו, זה היה מהר!",
    "גאים בך מאוד!",
    "משימה מאחורייך, כל הכבוד.",
    "אלופה של משימות!",
    "יפה מאוד! מגיע לך.",
    "עשית את זה בענק.",
    "סיום מושלם!",
    "עוד משימה בכיס, אלופה.",
    "כל הכבוד על ההתמדה.",
    "נגמר וטוב שנגמר – מעולה.",
    "איזה דיוק, אלופה!",
    "הרווחת את זה ביושר.",
    "פצצה! סיימת.",
    "עבודה עצמאית מעולה.",
    "אלופה! עכשיו זמן פנוי.",
    "איזה כיף שסיימת.",
    "לגמרי בכיס שלך.",
    "שיא חדש! כל הכבוד.",
    "הוכחת שאפשר, אלופה.",
    "סיימת בלי לוותר.",
    "אחלה סיום, אלופה!",
    "מצוין! אפשר להמשיך.",
]


async def save_with_retry(text: str, voice: str, rate: str, pitch: str, out_file: Path) -> bool:
    for attempt in range(1, 5):
        try:
            kwargs = {"rate": rate}
            if attempt < 4 and pitch:
                kwargs["pitch"] = pitch
            communicate = edge_tts.Communicate(text, voice, **kwargs)
            await communicate.save(str(out_file))
            return True
        except Exception as exc:
            wait = attempt * 2.5
            print(f"[WARN] {out_file.name} ניסיון {attempt}/4 נכשל: {exc} | ממתין {wait}s")
            await asyncio.sleep(wait)
    return False


async def generate_group(
    prefix: str, lines: list[str], voice: str, rate: str, pitch: str
) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ok = 0
    failed = []

    for i, text in enumerate(lines, start=1):
        out_file = OUT_DIR / f"{prefix}{i}.mp3"
        if out_file.exists() and out_file.stat().st_size > 1024:
            ok += 1
            continue

        saved = await save_with_retry(text, voice, rate, pitch, out_file)
        if saved and out_file.exists() and out_file.stat().st_size > 1024:
            ok += 1
            print(f"Saved: {out_file.name}")
        else:
            failed.append(out_file.name)
            if out_file.exists():
                out_file.unlink(missing_ok=True)

        await asyncio.sleep(1.2)

    print(f"[{prefix}] הושלמו {ok}/{len(lines)} קבצים. נכשלו: {failed}")


async def main() -> None:
    await generate_group("boy_win", LINES_BOYS, VOICE_BOYS, RATE_BOYS, PITCH_BOYS)
    await generate_group("girl_win", LINES_GIRLS, VOICE_GIRLS, RATE_GIRLS, PITCH_GIRLS)


if __name__ == "__main__":
    asyncio.run(main())