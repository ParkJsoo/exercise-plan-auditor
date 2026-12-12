# Optional body composition input

[한국어](../ko/body-input.md)

Body composition input is optional. Plans can be composed without it. Confirmed measurements are used only as references for goal discussions and later measurement comparisons. They do not determine strength, pain causes, rehabilitation stages, or exercise clearance.

## Input and confirmation

1. Select a PNG/JPEG photo or screenshot, or a single-page PDF. The size limit is 10 MB.
2. When using the local server on the same Mac, choose **Read values from report**, or enter values manually while viewing the original. Phones and tablets currently use manual comparison.
3. Compare metric names, decimal points, units, measurement date, and locations with the original. Correct errors and clear values that should not be used.
4. Enter the reviewer, acknowledge the comparison, and choose **Use confirmed values · remove original**.

Reading a report again preserves values you entered manually. If the reader detects multiple measurement dates or a date that differs from the one you entered, attach a single-date report or enter values and units from one date after comparing them with the original.

Editing confirmed measurements revokes their current confirmation. Confirm them again and review the plan before using them. Measurements in earlier finalized plans remain unchanged. If reading fails, remove the report and enter values manually, or continue without body composition input.

## Supported scope

| Input | Current behavior | Limitations |
|---|---|---|
| PNG/JPEG | Preview and local OCR candidates | Accuracy for blur, camera angles, and all device models is not validated |
| Single-page PDF | Local rendering/OCR and original comparison | Multiple pages are rejected; measurements from different dates are not merged automatically |
| HEIC/HEIF | Unsupported-format guidance; existing input retained | Convert on your device to PNG/JPEG/PDF before selecting |
| Manual entry | Date, value, unit, and reviewer recording | The user must verify the source |

Automatic candidates are limited to height, weight, skeletal muscle mass, body fat mass, and body fat percentage. The reader handles a limited notation with an explicit metric, number, and unit on the same line. Separate table cells, segmental metrics, unsupported numeric formats, ranges, and conflicting units require manual confirmation. It does not convert units or reconstruct decimal points. Verification with synthetic notation does not establish accuracy for actual InBody reports or all device models.

## Runtime and data handling

Automatic reading uses Swift, Vision, and PDFKit in the local server on the same Mac. It does not run OCR inside mobile browsers or automatically connect to another PC. Use manual comparison on Windows/Linux, phones, and tablets. Use manual confirmation when Swift tools are unavailable. PDF/image originals are processed in browser memory and through the local reader's standard input. They are not sent to external AI services or the InBody API, and are not saved as server files or in ordinary logs.

Small screens provide original/value switching, image zoom from 100% to 400%, and scrolling within the image. PDF display depends on the browser; a separate original-viewer link is available. Close any separately opened original tab after comparison. HEIC and actual mobile camera/OS PDF delivery are not validated.

Unconfirmed entries and originals remain in memory when switching panels and are excluded from workspace saves. Original previews are released after confirmation, removal, or closing the app. Comparing the original again requires reattaching it. Confirmed records contain metric names, values, units, dates, reviewers, and minimal source locations. Manual comparison can retain a location description when the page number is unknown. Original images are excluded. Do not enter real member information on shared devices.

Local API: `POST /api/v1/body-input/read`, with a raw binary body and `Content-Type: image/png`, `image/jpeg`, or `application/pdf`. Responses contain unconfirmed candidates, not verified member facts. Only local-host requests are accepted.
