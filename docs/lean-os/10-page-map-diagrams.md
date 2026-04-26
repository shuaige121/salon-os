# Page Map Diagrams

Source: `09-page-map.md`.

Current local web app: 98 `page.tsx` routes.

## 1. System Overview

```mermaid
flowchart LR
  Entry["/:locale"] --> Login["/login"]
  Entry --> Dashboard["/dashboard"]
  Login --> Dashboard
  ChangePassword["/change-password"] --> Dashboard
  Forbidden["/403"] --> Dashboard

  Dashboard --> Ops["Daily Ops"]
  Dashboard --> People["People"]
  Dashboard --> Reports["Reports"]
  Dashboard --> Settings["Settings"]
  Dashboard --> Admin["Admin"]
  Dashboard --> Mobile["Mobile"]

  Ops --> Cashier["/cashier"]
  Ops --> Bills["/bills"]
  Ops --> Approvals["/approvals"]
  Ops --> Inventory["/inventory"]

  People --> Members["/members"]
  People --> Staff["/staff"]
  People --> Attendance["/staff/attendance"]

  Reports --> Revenue["/reports/revenue/*"]
  Reports --> Pnl["/reports/pnl/*"]
  Reports --> StaffReports["/reports/staff/*"]
  Reports --> CustomerReports["/reports/customers/*"]
  Reports --> Compliance["GST / CPF / IR8A / Audit"]

  Settings --> StoreSetup["Stores / Entities / Users"]
  Settings --> CatalogSetup["Services / Cards / Payments"]
  Settings --> PayrollSetup["GST / CPF / Payroll / Staff Costs"]

  Admin --> Coupons["/admin/coupons"]
  Admin --> Gifts["/admin/gifts"]
  Admin --> AdminUsers["/admin/users"]
  Admin --> Mrrj["target: /admin/mrrj-sync"]

  Ops --> PosClock["POS staff clock<br/>target: /cashier/clock"]
  Mobile --> MobileHub["/m"]
  MobileHub --> Clock["fallback: /m/clock"]

  Comms["Comms / Support"] --> WA["/wa/*"]
  Comms --> Complaints["/complaints/*"]
  Comms --> Notify["/notify"]
  Comms --> Share["/share"]
  Public["/c"] --> FutureCustomer["future customer portal"]
```

## 2. Core Business Flow

```mermaid
flowchart TD
  PosClock["POS staff clock<br/>target: /cashier/clock<br/>attendance_logs.source=pos"] --> Attendance["/staff/attendance<br/>attendance_days"]
  MobileClock["fallback: /m/clock<br/>attendance_logs.source=mobile"] -.backup.-> Attendance
  Dashboard["/dashboard<br/>store/date exceptions"] --> Cashier["/cashier<br/>orders/order_items"]
  Cashier --> PosClock
  Members["/members<br/>customers/member_cards"] --> Cashier
  Cashier --> Bill["/bills/:sn<br/>payments/refunds/card_transactions"]
  Bill --> Approval["/approvals<br/>discount approvals"]
  Bill --> Commission["/schemes/commission + /reports/staff/commission<br/>commission_rules/commission_entries"]
  Attendance --> PayrollReport["/reports/staff/payroll<br/>payroll_runs/payroll_items"]
  Commission --> PayrollReport
  PayrollReport --> Compliance["/reports/compliance/cpf + /reports/gst + /reports/compliance/ir8a"]
  Bill --> RevenueReports["/reports/revenue/*"]
  RevenueReports --> Pnl["/reports/pnl/* + /reports/store-pnl"]
  Bill --> Audit["/reports/audit<br/>audit_logs"]
  Staff["/staff/:id<br/>staff/work_pass/terms"] --> Attendance
  Staff --> PayrollReport
```

## 3. Full Current Page Tree

```mermaid
flowchart TB
  subgraph AuthHome["Auth / Home / Shell"]
    P1["/:locale"]
    P2["/login"]
    P3["/change-password"]
    P4["/403"]
    P5["/demo"]
  end

  subgraph DailyOps["Daily Operations"]
    P6["/dashboard"]
    P7["/cashier"]
    P8["/cashier/new/apply-discount"]
    P9["/cashier/new/coupon-redeem"]
    P10["/cashier/new/gift-redeem"]
    P11["/approvals"]
    P12["/inventory"]
  end

  subgraph BillsMembers["Bills / Members"]
    P13["/bills"]
    P14["/bills/:sn"]
    P15["/members"]
    P16["/members/:id"]
  end

  subgraph StaffMobile["Staff / Mobile"]
    P17["/staff"]
    P18["/staff/:id"]
    P19["/staff/attendance"]
    P20["/m"]
    P21["fallback /m/clock"]
  end

  subgraph Reports["Reports"]
    P22["/reports"]
    P23["/reports/pnl"]
    P24["/reports/pnl/entity"]
    P25["/reports/pnl/monthly"]
    P26["/reports/pnl/by-entity"]
    P27["/reports/pnl/by-store"]
    P28["/reports/pnl/staff-detail"]
    P29["/reports/store-pnl"]
    P30["/reports/revenue"]
    P31["/reports/revenue/overview"]
    P32["/reports/revenue/daily"]
    P33["/reports/revenue/monthly"]
    P34["/reports/revenue/by-store"]
    P35["/reports/revenue/by-service"]
    P36["/reports/revenue/by-staff"]
    P37["/reports/revenue/payment-methods"]
    P38["/reports/revenue/topup"]
    P39["/reports/rfm"]
    P40["/reports/customers/overview"]
    P41["/reports/customers/retention"]
    P42["/reports/customers/balance"]
    P43["/reports/staff"]
    P44["/reports/staff/performance"]
    P45["/reports/staff/commission"]
    P46["/reports/staff/attendance"]
    P47["/reports/staff/payroll"]
    P48["/reports/gst"]
    P49["/reports/gst/f5"]
    P50["/reports/compliance/cpf"]
    P51["/reports/compliance/ir8a"]
    P52["/reports/cpf"]
    P53["/reports/ir8a"]
    P54["/reports/audit"]
  end

  subgraph Schemes["Schemes"]
    P55["/schemes"]
    P56["/schemes/card-type"]
    P57["/schemes/times-card"]
    P58["/schemes/commission"]
    P59["/schemes/integral"]
    P60["/schemes/coupon"]
    P61["/schemes/gift"]
  end

  subgraph Settings["Settings"]
    P62["/settings"]
    P63["/settings/stores"]
    P64["/settings/entities"]
    P65["/settings/brands"]
    P66["/settings/users"]
    P67["/settings/roles"]
    P68["/settings/departments"]
    P69["/settings/services"]
    P70["/settings/card-types"]
    P71["/settings/payment-methods"]
    P72["/settings/opening-hours"]
    P73["/settings/price-strategy"]
    P74["/settings/discount-tiers"]
    P75["/settings/gst"]
    P76["/settings/cpf"]
    P77["/settings/payroll"]
    P78["/settings/staff-costs"]
    P79["/settings/thresholds"]
    P80["/settings/cost-guard"]
    P81["/settings/rates"]
  end

  subgraph Admin["Admin"]
    P82["/admin"]
    P83["/admin/coupons"]
    P84["/admin/coupons/issue"]
    P85["/admin/gifts"]
    P86["/admin/gifts/new"]
    P87["/admin/users"]
  end

  subgraph CommsSupport["WA / Complaints / Notify / Share"]
    P88["/wa"]
    P89["/wa/history"]
    P90["/wa/broadcast"]
    P91["/wa/templates"]
    P92["/complaints"]
    P93["/complaints/:id"]
    P94["/complaints/categories"]
    P95["/complaints/sla"]
    P96["/notify"]
    P97["/share"]
  end

  subgraph PublicShell["Public"]
    P98["/c"]
  end

  P1 --> P6
  P2 --> P6
  P3 --> P6
  P4 --> P6
  P6 --> P7
  P6 --> P13
  P6 --> P15
  P6 --> P17
  P6 --> P22
  P6 --> P62
  P6 --> P82
  P6 --> P20

  P7 --> P8
  P7 --> P9
  P7 --> P10
  P7 --> PosClockTarget["target /cashier/clock"]
  P7 --> P13
  P7 --> P15
  P8 --> P11

  P13 --> P14
  P14 --> P15
  P15 --> P16
  P16 --> P7

  P17 --> P18
  P17 --> P19
  P20 --> P21

  P22 --> P23
  P23 --> P24
  P23 --> P25
  P23 --> P29
  P30 --> P31
  P30 --> P32
  P30 --> P33
  P30 --> P34
  P30 --> P35
  P30 --> P36
  P30 --> P37
  P30 --> P38
  P43 --> P44
  P43 --> P45
  P43 --> P46
  P43 --> P47
  P48 --> P49

  P55 --> P56
  P55 --> P57
  P55 --> P58
  P55 --> P59
  P55 --> P60
  P55 --> P61

  P62 --> P63
  P62 --> P64
  P62 --> P65
  P62 --> P66
  P62 --> P67
  P62 --> P68
  P62 --> P69
  P62 --> P70
  P62 --> P71
  P62 --> P72
  P62 --> P73
  P62 --> P74
  P62 --> P75
  P62 --> P76
  P62 --> P77
  P62 --> P78
  P62 --> P79
  P62 --> P80
  P62 --> P81

  P82 --> P83
  P83 --> P84
  P82 --> P85
  P85 --> P86
  P82 --> P87

  P88 --> P89
  P88 --> P90
  P88 --> P91
  P92 --> P93
  P92 --> P94
  P92 --> P95
```

## 4. Target Pages Not Yet Separate Local Routes

```mermaid
flowchart LR
  Target["Target product routes"] --> Appointments["/appointments<br/>/appointments/new<br/>/appointments/:id"]
  Target --> Payroll["/payroll<br/>/payroll/:id"]
  Target --> Commission["/commission"]
  Target --> Orders["/orders"]
  Target --> Customers["/customers"]
  Target --> Attendance["/attendance"]

  Orders -.current alias.-> Bills["/bills"]
  Customers -.current alias.-> Members["/members"]
  Attendance -.current alias.-> StaffAttendance["/staff/attendance"]
  Commission -.current alias.-> SchemeCommission["/schemes/commission"]
  Payroll -.partly surfaced.-> PayrollReports["/reports/staff/payroll + /settings/payroll"]
```
