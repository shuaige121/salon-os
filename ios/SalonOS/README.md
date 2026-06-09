# Salon OS iPhone App

Native SwiftUI iPhone app for Salon OS.

## Open

Open `SalonOS.xcodeproj` in Xcode, select a Team under Signing & Capabilities,
then run on an iPhone or simulator.

## Current Native Prototype

- Uses SwiftUI app lifecycle and native `TabView` navigation.
- Starts as an admin demo so the permission model is visible immediately.
- Supports three role previews from the top-right role menu:
  - `员工`: only sees the main pages and subpages opened by admin.
  - `店长`: gets extra operational pages such as scheduling and team status.
  - `管理员`: gets scheduling, team, reports, and permission settings.
- Admin can configure employee visibility for:
  - Main pages: Today, Appointments, Clients, Service Orders, My.
  - Subpages/actions: clock-in, appointment status, client balance/history/notes,
    order items/commission, attendance, commission, leave, notifications.

## Legacy Web Shell

`SalonWebView.swift` and `AppConfig.swift` are still kept in the project for the
previous web-shell path. They are not used by the current `ContentView`, but can
be wired back as a native page later if needed.

## Notes

This is intentionally isolated under `ios/SalonOS/` and does not modify the
existing `web`, `api`, or `shared` code.

For App Store submission, replace demo state with real login/session data,
connect permissions to backend role configuration, set the Apple Developer Team,
then archive from Xcode.
