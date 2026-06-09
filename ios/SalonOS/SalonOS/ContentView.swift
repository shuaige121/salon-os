import SwiftUI

struct ContentView: View {
    @StateObject private var model = NativeAppModel()

    var body: some View {
        let pages = model.pages(for: model.role)

        TabView(selection: $model.selectedPage) {
            ForEach(pages) { page in
                NavigationStack {
                    pageContent(page)
                        .navigationTitle(page.title)
                        .toolbar {
                            ToolbarItem(placement: .navigationBarTrailing) {
                                RoleMenu(role: $model.role)
                            }
                        }
                }
                .tabItem {
                    Label(page.title, systemImage: page.symbol)
                }
                .tag(page)
            }
        }
        .tint(.salonGreen)
        .background(Color.salonCanvas)
        .onAppear {
            model.ensureVisibleSelection()
        }
    }

    @ViewBuilder
    private func pageContent(_ page: MainPage) -> some View {
        switch page {
        case .today:
            TodayView(model: model)
        case .appointments:
            AppointmentsView(model: model)
        case .clients:
            ClientsView(model: model)
        case .orders:
            ServiceOrdersView(model: model)
        case .schedule:
            ScheduleView(model: model)
        case .team:
            TeamView(model: model)
        case .reports:
            ReportsView()
        case .settings:
            PermissionSettingsView(model: model)
        case .my:
            MyView(model: model)
        }
    }
}

final class NativeAppModel: ObservableObject {
    @Published var role: AppRole = .admin {
        didSet { ensureVisibleSelection() }
    }

    @Published var selectedPage: MainPage = .today

    @Published var staffMainPages: Set<MainPage> = [
        .today,
        .appointments,
        .clients,
        .my
    ] {
        didSet { ensureVisibleSelection() }
    }

    @Published var staffFeatures: Set<EmployeeFeature> = [
        .clockIn,
        .todayTasks,
        .appointmentStatus,
        .clientTags,
        .clientNotes,
        .attendance,
        .commission,
        .notifications
    ]

    func pages(for role: AppRole) -> [MainPage] {
        switch role {
        case .employee:
            let visible = MainPage.employeeAssignable.filter { staffMainPages.contains($0) }
            return visible.isEmpty ? [.today] : visible
        case .manager:
            return [.today, .appointments, .schedule, .team, .my]
        case .admin:
            return [.today, .schedule, .team, .reports, .settings]
        }
    }

    func canSee(_ feature: EmployeeFeature) -> Bool {
        role != .employee || staffFeatures.contains(feature)
    }

    func isStaffPageEnabled(_ page: MainPage) -> Bool {
        staffMainPages.contains(page)
    }

    func isStaffFeatureEnabled(_ feature: EmployeeFeature) -> Bool {
        staffFeatures.contains(feature)
    }

    func setStaffPage(_ page: MainPage, enabled: Bool) {
        var next = staffMainPages
        if enabled {
            next.insert(page)
        } else {
            next.remove(page)
        }

        if next.isEmpty {
            next.insert(.today)
        }

        staffMainPages = next
    }

    func setStaffFeature(_ feature: EmployeeFeature, enabled: Bool) {
        var next = staffFeatures
        if enabled {
            next.insert(feature)
        } else {
            next.remove(feature)
        }
        staffFeatures = next
    }

    func ensureVisibleSelection() {
        let visiblePages = pages(for: role)
        if !visiblePages.contains(selectedPage) {
            selectedPage = visiblePages.first ?? .today
        }
    }
}

enum AppRole: String, CaseIterable, Identifiable {
    case employee
    case manager
    case admin

    var id: String { rawValue }

    var title: String {
        switch self {
        case .employee: "员工"
        case .manager: "店长"
        case .admin: "管理员"
        }
    }

    var subtitle: String {
        switch self {
        case .employee: "只看到管理员开放的主页和子页面"
        case .manager: "多看排班、团队、门店执行"
        case .admin: "配置权限、看全局报表"
        }
    }

    var badgeColor: Color {
        switch self {
        case .employee: .salonGreen
        case .manager: .salonAmber
        case .admin: .salonInk
        }
    }
}

enum MainPage: String, CaseIterable, Identifiable, Hashable {
    case today
    case appointments
    case clients
    case orders
    case schedule
    case team
    case reports
    case settings
    case my

    var id: String { rawValue }

    static let employeeAssignable: [MainPage] = [.today, .appointments, .clients, .orders, .my]

    var title: String {
        switch self {
        case .today: "今日"
        case .appointments: "预约"
        case .clients: "客人"
        case .orders: "开单"
        case .schedule: "排班"
        case .team: "团队"
        case .reports: "报表"
        case .settings: "权限"
        case .my: "我的"
        }
    }

    var symbol: String {
        switch self {
        case .today: "sun.max"
        case .appointments: "calendar"
        case .clients: "person.2"
        case .orders: "doc.text"
        case .schedule: "calendar.badge.clock"
        case .team: "person.3"
        case .reports: "chart.bar.xaxis"
        case .settings: "slider.horizontal.3"
        case .my: "person.crop.circle"
        }
    }

    var summary: String {
        switch self {
        case .today: "班次、打卡、下一位客人"
        case .appointments: "预约列表、到店状态、服务进度"
        case .clients: "会员资料、备注、服务历史"
        case .orders: "服务单、产品、业绩归属"
        case .schedule: "排班、请假、临时换班"
        case .team: "员工状态、迟到、服务中"
        case .reports: "门店指标、现金流、员工表现"
        case .settings: "配置员工可见主页和子页面"
        case .my: "出勤、业绩、通知、账号"
        }
    }
}

enum EmployeeFeature: String, CaseIterable, Identifiable, Hashable {
    case clockIn
    case todayTasks
    case appointmentStatus
    case clientBalance
    case clientHistory
    case clientTags
    case clientNotes
    case orderItems
    case orderCommission
    case attendance
    case commission
    case leaveRequest
    case notifications

    var id: String { rawValue }

    var parent: MainPage {
        switch self {
        case .clockIn, .todayTasks:
            .today
        case .appointmentStatus:
            .appointments
        case .clientBalance, .clientHistory, .clientTags, .clientNotes:
            .clients
        case .orderItems, .orderCommission:
            .orders
        case .attendance, .commission, .leaveRequest, .notifications:
            .my
        }
    }

    var title: String {
        switch self {
        case .clockIn: "打卡入口"
        case .todayTasks: "今日待办"
        case .appointmentStatus: "预约状态操作"
        case .clientBalance: "会员余额"
        case .clientHistory: "消费历史"
        case .clientTags: "客人标签"
        case .clientNotes: "服务备注"
        case .orderItems: "选择项目和产品"
        case .orderCommission: "业绩归属"
        case .attendance: "我的出勤"
        case .commission: "提成预估"
        case .leaveRequest: "请假申请"
        case .notifications: "通知"
        }
    }

    var detail: String {
        switch self {
        case .clockIn: "允许员工在首页签到、签退"
        case .todayTasks: "显示服务提醒、待确认项目"
        case .appointmentStatus: "允许切换已到店、服务中、完成"
        case .clientBalance: "显示余额、次卡、套餐"
        case .clientHistory: "显示历史项目和消费记录"
        case .clientTags: "显示偏好、敏感标签"
        case .clientNotes: "允许看服务备注和过敏提醒"
        case .orderItems: "允许员工创建服务明细"
        case .orderCommission: "允许员工看到业绩拆分"
        case .attendance: "显示本月出勤记录"
        case .commission: "显示本月预估提成"
        case .leaveRequest: "允许提交请假"
        case .notifications: "接收门店通知和系统消息"
        }
    }

    var symbol: String {
        switch self {
        case .clockIn: "qrcode.viewfinder"
        case .todayTasks: "checklist"
        case .appointmentStatus: "checkmark.circle"
        case .clientBalance: "creditcard"
        case .clientHistory: "clock.arrow.circlepath"
        case .clientTags: "tag"
        case .clientNotes: "note.text"
        case .orderItems: "cart"
        case .orderCommission: "percent"
        case .attendance: "calendar.day.timeline.left"
        case .commission: "dollarsign.circle"
        case .leaveRequest: "figure.walk.departure"
        case .notifications: "bell"
        }
    }
}

private struct RoleMenu: View {
    @Binding var role: AppRole

    var body: some View {
        Menu {
            Picker("演示角色", selection: $role) {
                ForEach(AppRole.allCases) { role in
                    Text(role.title).tag(role)
                }
            }
        } label: {
            HStack(spacing: 6) {
                Circle()
                    .fill(role.badgeColor)
                    .frame(width: 8, height: 8)
                Text(role.title)
                    .font(.footnote.weight(.semibold))
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 7)
            .background(Color.salonPanel, in: Capsule())
        }
        .accessibilityLabel("切换演示角色")
    }
}

private struct TodayView: View {
    @ObservedObject var model: NativeAppModel

    var body: some View {
        ScreenScroll {
            RoleHeader(role: model.role)

            switch model.role {
            case .employee:
                EmployeeToday(model: model)
            case .manager:
                ManagerToday()
            case .admin:
                AdminToday()
            }
        }
    }
}

private struct EmployeeToday: View {
    @ObservedObject var model: NativeAppModel

    var body: some View {
        VStack(spacing: 14) {
            MetricStrip(metrics: [
                Metric(title: "今日班次", value: "10:30-20:30", footnote: "ION #03-12"),
                Metric(title: "下一位", value: "11:20", footnote: "Jenny Tan · 染护"),
                Metric(title: "待办", value: model.canSee(.todayTasks) ? "3" : "-", footnote: "补备注、确认项目")
            ])

            if model.canSee(.clockIn) {
                ActionPanel(
                    title: "到店打卡",
                    subtitle: "距离门店 42m，可以签到",
                    symbol: "qrcode.viewfinder",
                    buttonTitle: "扫码打卡"
                )
            }

            if model.canSee(.todayTasks) {
                SectionBlock(title: "今日待办", subtitle: "只展示和员工本人相关的动作") {
                    TaskRow(symbol: "person.crop.circle.badge.checkmark", title: "确认 Alice 的护理备注", subtitle: "服务前 15 分钟")
                    TaskRow(symbol: "doc.text.magnifyingglass", title: "补充订单 #SO-1048 项目", subtitle: "店长待审核")
                    TaskRow(symbol: "bell.badge", title: "查看门店晚班通知", subtitle: "18:00 前确认")
                }
            }

            NextAppointmentCard()
        }
    }
}

private struct ManagerToday: View {
    var body: some View {
        VStack(spacing: 14) {
            MetricStrip(metrics: [
                Metric(title: "已到岗", value: "8/10", footnote: "2 人未打卡"),
                Metric(title: "今日预约", value: "32", footnote: "6 单待确认"),
                Metric(title: "服务中", value: "5", footnote: "1 单超时")
            ])

            SectionBlock(title: "门店执行", subtitle: "店长优先看现场状态") {
                TaskRow(symbol: "exclamationmark.triangle", title: "Cathy 迟到 12 分钟", subtitle: "需要确认原因")
                TaskRow(symbol: "clock.badge.exclamationmark", title: "染发区 1 单超时", subtitle: "建议调整下一单")
                TaskRow(symbol: "arrow.triangle.2.circlepath", title: "晚班缺 1 位助理", subtitle: "可从 Bugis 调人")
            }

            ActionPanel(
                title: "快速调班",
                subtitle: "给晚班添加临时助理，自动通知员工",
                symbol: "calendar.badge.plus",
                buttonTitle: "去排班"
            )
        }
    }
}

private struct AdminToday: View {
    var body: some View {
        ScreenMetricGrid()
            .padding(.top, 2)

        SectionBlock(title: "管理员关注", subtitle: "跨门店、权限、异常") {
            TaskRow(symbol: "lock.shield", title: "员工端权限模板已更新", subtitle: "4 个主页开放，8 个子页面开放")
            TaskRow(symbol: "banknote", title: "昨日现金差异 S$18.20", subtitle: "等待店长复核")
            TaskRow(symbol: "person.3.sequence", title: "3 位新员工待分配角色", subtitle: "设置后才能登录 App")
        }
    }
}

private struct AppointmentsView: View {
    @ObservedObject var model: NativeAppModel

    private let appointments = [
        Appointment(time: "10:30", client: "Alice Lim", service: "洗剪吹", staff: "Annie", status: "已到店"),
        Appointment(time: "11:20", client: "Jenny Tan", service: "染护套餐", staff: "你", status: "待开始"),
        Appointment(time: "13:00", client: "Wang Mei", service: "头皮护理", staff: "Grace", status: "待确认"),
        Appointment(time: "16:40", client: "Chloe Ng", service: "烫发", staff: "Cathy", status: "未到店")
    ]

    var body: some View {
        ScreenScroll {
            PermissionHint(model: model, page: .appointments)

            SectionBlock(title: "今天预约", subtitle: "员工端聚焦本人预约，店长/管理员看全店") {
                ForEach(appointments) { appointment in
                    AppointmentRow(appointment: appointment, canChangeStatus: model.canSee(.appointmentStatus))
                }
            }
        }
    }
}

private struct ClientsView: View {
    @ObservedObject var model: NativeAppModel

    var body: some View {
        ScreenScroll {
            PermissionHint(model: model, page: .clients)

            SearchBar(title: "手机号 / 姓名 / 会员码")

            SectionBlock(title: "最近服务客人", subtitle: "员工只看服务需要的信息") {
                ClientCard(
                    name: "Alice Lim",
                    mobile: "+65 9*** 2188",
                    tags: model.canSee(.clientTags) ? ["怕冷", "染膏 6N", "敏感头皮"] : [],
                    showBalance: model.canSee(.clientBalance),
                    showHistory: model.canSee(.clientHistory),
                    showNotes: model.canSee(.clientNotes)
                )

                ClientCard(
                    name: "Jenny Tan",
                    mobile: "+65 8*** 0316",
                    tags: model.canSee(.clientTags) ? ["指定 Annie", "周末方便"] : [],
                    showBalance: model.canSee(.clientBalance),
                    showHistory: model.canSee(.clientHistory),
                    showNotes: model.canSee(.clientNotes)
                )
            }
        }
    }
}

private struct ServiceOrdersView: View {
    @ObservedObject var model: NativeAppModel

    var body: some View {
        ScreenScroll {
            PermissionHint(model: model, page: .orders)

            ActionPanel(
                title: "新建服务单",
                subtitle: "先记录服务项目，收款由前台或店长确认",
                symbol: "doc.badge.plus",
                buttonTitle: "开始开单"
            )

            if model.canSee(.orderItems) {
                SectionBlock(title: "服务项目", subtitle: "员工可录入本次服务内容") {
                    OrderLine(title: "剪发", amount: "S$48", owner: "Annie")
                    OrderLine(title: "头皮护理", amount: "S$88", owner: "Grace")
                    OrderLine(title: "Milbon 护发", amount: "S$42", owner: "Annie")
                }
            }

            if model.canSee(.orderCommission) {
                SectionBlock(title: "业绩归属", subtitle: "员工可见自己相关拆分") {
                    TaskRow(symbol: "percent", title: "Annie 70% · Grace 30%", subtitle: "待店长确认")
                }
            }
        }
    }
}

private struct ScheduleView: View {
    @ObservedObject var model: NativeAppModel

    var body: some View {
        ScreenScroll {
            RoleHeader(role: model.role)

            SectionBlock(title: "本周排班", subtitle: "店长可调门店班表，管理员可看跨店") {
                ShiftRow(name: "Annie", role: "Stylist", shift: "10:30-20:30", status: "已确认")
                ShiftRow(name: "Grace", role: "Therapist", shift: "12:00-21:30", status: "待确认")
                ShiftRow(name: "Cathy", role: "Colourist", shift: "休息", status: "可换班")
                ShiftRow(name: "Ivy", role: "Assistant", shift: "17:00-22:00", status: "临时班")
            }

            ActionPanel(
                title: "智能补班",
                subtitle: "晚高峰缺 1 位助理，系统建议 Ivy 或 Peggy",
                symbol: "sparkles",
                buttonTitle: "生成建议"
            )
        }
    }
}

private struct TeamView: View {
    @ObservedObject var model: NativeAppModel

    var body: some View {
        ScreenScroll {
            RoleHeader(role: model.role)

            MetricStrip(metrics: [
                Metric(title: "在岗", value: "8", footnote: "含 1 临时班"),
                Metric(title: "服务中", value: "5", footnote: "平均 42 分钟"),
                Metric(title: "可接单", value: "3", footnote: "2 位 15 分钟内空闲")
            ])

            SectionBlock(title: "员工状态", subtitle: "店长现场调度用") {
                TeamMemberRow(name: "Annie", role: "Stylist", status: "服务中", accent: .salonGreen)
                TeamMemberRow(name: "Grace", role: "Therapist", status: "11:45 空闲", accent: .salonBlue)
                TeamMemberRow(name: "Cathy", role: "Colourist", status: "迟到", accent: .salonRed)
                TeamMemberRow(name: "Ivy", role: "Assistant", status: "可支援", accent: .salonAmber)
            }
        }
    }
}

private struct ReportsView: View {
    var body: some View {
        ScreenScroll {
            ScreenMetricGrid()

            SectionBlock(title: "管理报表", subtitle: "管理员默认可见，员工端不出现") {
                ReportRow(title: "今日营业额", value: "S$8,420", trend: "+12%")
                ReportRow(title: "会员充值", value: "S$2,180", trend: "+8%")
                ReportRow(title: "现金差异", value: "S$18.20", trend: "待复核")
                ReportRow(title: "员工人效", value: "S$702/人", trend: "+5%")
            }
        }
    }
}

private struct PermissionSettingsView: View {
    @ObservedObject var model: NativeAppModel

    var body: some View {
        ScreenScroll {
            RoleHeader(role: model.role)

            SectionBlock(
                title: "员工端主页",
                subtitle: "当前开放 \(model.staffMainPages.count)/\(MainPage.employeeAssignable.count) 个主页"
            ) {
                ForEach(MainPage.employeeAssignable) { page in
                    ToggleRow(
                        title: page.title,
                        subtitle: page.summary,
                        symbol: page.symbol,
                        isOn: Binding(
                            get: { model.isStaffPageEnabled(page) },
                            set: { model.setStaffPage(page, enabled: $0) }
                        )
                    )
                }
            }

            SectionBlock(title: "员工端子页面", subtitle: "可精确控制员工看到哪些信息和动作") {
                ForEach(MainPage.employeeAssignable) { page in
                    let features = EmployeeFeature.allCases.filter { $0.parent == page }
                    if !features.isEmpty {
                        FeatureGroup(
                            page: page,
                            features: features,
                            model: model
                        )
                    }
                }
            }

            SectionBlock(title: "角色额外主页", subtitle: "系统固定给管理角色，不受员工模板影响") {
                StaticPermissionRow(role: "店长", pages: "排班、团队、全店预约、开单")
                StaticPermissionRow(role: "管理员", pages: "排班、团队、报表、权限设置")
            }
        }
    }
}

private struct MyView: View {
    @ObservedObject var model: NativeAppModel

    var body: some View {
        ScreenScroll {
            RoleHeader(role: model.role)

            SectionBlock(title: "我的工作", subtitle: "员工端只显示管理员开放的子页面") {
                if model.canSee(.attendance) {
                    TaskRow(symbol: "calendar", title: "本月出勤", subtitle: "18 天 · 迟到 1 次 · 请假 0.5 天")
                }

                if model.canSee(.commission) {
                    TaskRow(symbol: "dollarsign.circle", title: "预估提成", subtitle: "S$1,284 · 以月底审核为准")
                }

                if model.canSee(.leaveRequest) {
                    TaskRow(symbol: "figure.walk.departure", title: "请假申请", subtitle: "可提交年假、病假、调休")
                }

                if model.canSee(.notifications) {
                    TaskRow(symbol: "bell", title: "通知", subtitle: "3 条未读 · 晚班安排已更新")
                }

                if model.role == .employee && !model.canSee(.attendance) && !model.canSee(.commission) && !model.canSee(.leaveRequest) && !model.canSee(.notifications) {
                    EmptyPermissionView(text: "管理员暂未开放我的页面子功能")
                }
            }

            SectionBlock(title: "账号", subtitle: model.role.subtitle) {
                TaskRow(symbol: "faceid", title: "Face ID 登录", subtitle: "下个版本接真实账号后启用")
                TaskRow(symbol: "globe", title: "语言", subtitle: "中文 / English")
            }
        }
    }
}

private struct RoleHeader: View {
    let role: AppRole

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Circle()
                    .fill(role.badgeColor)
                    .frame(width: 10, height: 10)
                Text(role.title)
                    .font(.headline)
                Spacer()
                Text("原生 iPhone")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
            }

            Text(role.subtitle)
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .padding(16)
        .background(Color.salonPanel, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

private struct PermissionHint: View {
    @ObservedObject var model: NativeAppModel
    let page: MainPage

    var body: some View {
        if model.role == .employee {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "lock.shield")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Color.salonGreen)
                VStack(alignment: .leading, spacing: 3) {
                    Text("员工权限由管理员配置")
                        .font(.subheadline.weight(.semibold))
                    Text("\(page.title) 主页已开放，子页面按权限显示。")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }
            .padding(14)
            .background(Color.salonGreen.opacity(0.08), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
    }
}

private struct SectionBlock<Content: View>: View {
    let title: String
    let subtitle: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(.headline)
                Text(subtitle)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            VStack(spacing: 0) {
                content
            }
        }
        .padding(16)
        .background(Color.salonPanel, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

private struct ActionPanel: View {
    let title: String
    let subtitle: String
    let symbol: String
    let buttonTitle: String

    var body: some View {
        HStack(spacing: 14) {
            IconBox(symbol: symbol, color: .salonGreen)
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(.headline)
                Text(subtitle)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 8)
            Button(buttonTitle) {}
                .font(.footnote.weight(.semibold))
                .buttonStyle(.borderedProminent)
                .tint(.salonGreen)
        }
        .padding(16)
        .background(Color.salonPanel, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

private struct MetricStrip: View {
    let metrics: [Metric]

    var body: some View {
        HStack(spacing: 10) {
            ForEach(metrics) { metric in
                VStack(alignment: .leading, spacing: 6) {
                    Text(metric.title)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text(metric.value)
                        .font(.headline)
                        .minimumScaleFactor(0.8)
                    Text(metric.footnote)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
                .frame(maxWidth: .infinity, minHeight: 88, alignment: .topLeading)
                .padding(12)
                .background(Color.salonPanel, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            }
        }
    }
}

private struct ScreenMetricGrid: View {
    var body: some View {
        MetricStrip(metrics: [
            Metric(title: "今日营业", value: "S$8.4k", footnote: "较昨日 +12%"),
            Metric(title: "预约完成", value: "26/32", footnote: "6 单进行中"),
            Metric(title: "门店健康", value: "92", footnote: "2 个异常")
        ])
    }
}

private struct TaskRow: View {
    let symbol: String
    let title: String
    let subtitle: String

    var body: some View {
        RowShell {
            IconBox(symbol: symbol, color: .salonGreen)
            VStack(alignment: .leading, spacing: 3) {
                Text(title)
                    .font(.subheadline.weight(.semibold))
                Text(subtitle)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }
        }
    }
}

private struct AppointmentRow: View {
    let appointment: Appointment
    let canChangeStatus: Bool

    var body: some View {
        RowShell {
            VStack(alignment: .leading, spacing: 3) {
                Text(appointment.time)
                    .font(.headline)
                Text(appointment.staff)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .frame(width: 58, alignment: .leading)

            VStack(alignment: .leading, spacing: 3) {
                Text(appointment.client)
                    .font(.subheadline.weight(.semibold))
                Text(appointment.service)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            Spacer()

            Text(canChangeStatus ? appointment.status : "只读")
                .font(.caption.weight(.semibold))
                .foregroundStyle(canChangeStatus ? Color.salonGreen : Color.secondary)
                .padding(.horizontal, 9)
                .padding(.vertical, 5)
                .background((canChangeStatus ? Color.salonGreen : Color.gray).opacity(0.1), in: Capsule())
        }
    }
}

private struct ClientCard: View {
    let name: String
    let mobile: String
    let tags: [String]
    let showBalance: Bool
    let showHistory: Bool
    let showNotes: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                IconBox(symbol: "person.crop.circle", color: .salonBlue)
                VStack(alignment: .leading, spacing: 3) {
                    Text(name)
                        .font(.subheadline.weight(.semibold))
                    Text(mobile)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }

            if !tags.isEmpty {
                FlowTags(tags: tags)
            }

            VStack(spacing: 8) {
                if showBalance {
                    InfoLine(title: "余额 / 次卡", value: "S$326 · 护理 3 次")
                }
                if showHistory {
                    InfoLine(title: "最近消费", value: "3 月 28 日 · 染护套餐")
                }
                if showNotes {
                    InfoLine(title: "服务备注", value: "头皮敏感，避免高温")
                }
                if !showBalance && !showHistory && !showNotes {
                    EmptyPermissionView(text: "管理员未开放余额、历史和备注")
                }
            }
        }
        .padding(.vertical, 12)

        Divider()
    }
}

private struct OrderLine: View {
    let title: String
    let amount: String
    let owner: String

    var body: some View {
        RowShell {
            IconBox(symbol: "scissors", color: .salonAmber)
            VStack(alignment: .leading, spacing: 3) {
                Text(title)
                    .font(.subheadline.weight(.semibold))
                Text("业绩员工：\(owner)")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Text(amount)
                .font(.subheadline.weight(.semibold))
        }
    }
}

private struct ShiftRow: View {
    let name: String
    let role: String
    let shift: String
    let status: String

    var body: some View {
        RowShell {
            IconBox(symbol: "person.fill", color: .salonBlue)
            VStack(alignment: .leading, spacing: 3) {
                Text(name)
                    .font(.subheadline.weight(.semibold))
                Text(role)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 3) {
                Text(shift)
                    .font(.subheadline.weight(.semibold))
                Text(status)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

private struct TeamMemberRow: View {
    let name: String
    let role: String
    let status: String
    let accent: Color

    var body: some View {
        RowShell {
            IconBox(symbol: "person", color: accent)
            VStack(alignment: .leading, spacing: 3) {
                Text(name)
                    .font(.subheadline.weight(.semibold))
                Text(role)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Text(status)
                .font(.caption.weight(.semibold))
                .padding(.horizontal, 9)
                .padding(.vertical, 5)
                .background(accent.opacity(0.12), in: Capsule())
                .foregroundStyle(accent)
        }
    }
}

private struct ReportRow: View {
    let title: String
    let value: String
    let trend: String

    var body: some View {
        RowShell {
            VStack(alignment: .leading, spacing: 3) {
                Text(title)
                    .font(.subheadline.weight(.semibold))
                Text(trend)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Text(value)
                .font(.headline)
        }
    }
}

private struct ToggleRow: View {
    let title: String
    let subtitle: String
    let symbol: String
    @Binding var isOn: Bool

    var body: some View {
        Toggle(isOn: $isOn) {
            HStack(spacing: 12) {
                IconBox(symbol: symbol, color: isOn ? .salonGreen : .gray)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title)
                        .font(.subheadline.weight(.semibold))
                    Text(subtitle)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .toggleStyle(.switch)
        .tint(.salonGreen)
        .padding(.vertical, 10)

        Divider()
    }
}

private struct FeatureGroup: View {
    let page: MainPage
    let features: [EmployeeFeature]
    @ObservedObject var model: NativeAppModel

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label(page.title, systemImage: page.symbol)
                    .font(.subheadline.weight(.semibold))
                Spacer()
                Text(model.isStaffPageEnabled(page) ? "主页已开放" : "主页关闭")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(model.isStaffPageEnabled(page) ? Color.salonGreen : Color.secondary)
            }

            ForEach(features) { feature in
                ToggleRow(
                    title: feature.title,
                    subtitle: feature.detail,
                    symbol: feature.symbol,
                    isOn: Binding(
                        get: { model.isStaffFeatureEnabled(feature) },
                        set: { model.setStaffFeature(feature, enabled: $0) }
                    )
                )
                .disabled(!model.isStaffPageEnabled(page))
                .opacity(model.isStaffPageEnabled(page) ? 1 : 0.45)
            }
        }
        .padding(.vertical, 8)
    }
}

private struct StaticPermissionRow: View {
    let role: String
    let pages: String

    var body: some View {
        RowShell {
            IconBox(symbol: "lock.open", color: .salonInk)
            VStack(alignment: .leading, spacing: 3) {
                Text(role)
                    .font(.subheadline.weight(.semibold))
                Text(pages)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

private struct NextAppointmentCard: View {
    var body: some View {
        SectionBlock(title: "下一位客人", subtitle: "服务前信息只保留必要内容") {
            TaskRow(symbol: "person.text.rectangle", title: "Jenny Tan · 11:20", subtitle: "染护套餐 · 上次配方 6N + 7A")
            TaskRow(symbol: "note.text", title: "服务提醒", subtitle: "头皮偏敏感，洗发水用低刺激款")
        }
    }
}

private struct SearchBar: View {
    let title: String

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(.secondary)
            Text(title)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            Spacer()
            Image(systemName: "qrcode.viewfinder")
                .foregroundStyle(Color.salonGreen)
        }
        .padding(14)
        .background(Color.salonPanel, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

private struct RowShell<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        HStack(spacing: 12) {
            content
        }
        .padding(.vertical, 11)

        Divider()
    }
}

private struct IconBox: View {
    let symbol: String
    let color: Color

    var body: some View {
        Image(systemName: symbol)
            .font(.body.weight(.semibold))
            .foregroundStyle(color)
            .frame(width: 36, height: 36)
            .background(color.opacity(0.11), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

private struct FlowTags: View {
    let tags: [String]

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 82), spacing: 8)], alignment: .leading, spacing: 8) {
            ForEach(tags, id: \.self) { tag in
                Text(tag)
                    .font(.caption.weight(.semibold))
                    .lineLimit(1)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 6)
                    .frame(maxWidth: .infinity)
                    .background(Color.salonGreen.opacity(0.09), in: Capsule())
                    .foregroundStyle(Color.salonGreen)
            }
        }
    }
}

private struct InfoLine: View {
    let title: String
    let value: String

    var body: some View {
        HStack(alignment: .top) {
            Text(title)
                .font(.caption)
                .foregroundStyle(.secondary)
                .frame(width: 76, alignment: .leading)
            Text(value)
                .font(.footnote.weight(.semibold))
            Spacer()
        }
    }
}

private struct EmptyPermissionView: View {
    let text: String

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "eye.slash")
            Text(text)
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Color.gray.opacity(0.08), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

private struct ScreenScroll<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                content
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 24)
        }
        .background(Color.salonCanvas)
    }
}

private struct Metric: Identifiable {
    let id = UUID()
    let title: String
    let value: String
    let footnote: String
}

private struct Appointment: Identifiable {
    let id = UUID()
    let time: String
    let client: String
    let service: String
    let staff: String
    let status: String
}

private extension Color {
    static let salonCanvas = Color(red: 0.965, green: 0.957, blue: 0.936)
    static let salonPanel = Color(red: 1.0, green: 0.995, blue: 0.982)
    static let salonGreen = Color(red: 0.10, green: 0.42, blue: 0.36)
    static let salonInk = Color(red: 0.12, green: 0.12, blue: 0.11)
    static let salonAmber = Color(red: 0.78, green: 0.45, blue: 0.18)
    static let salonBlue = Color(red: 0.18, green: 0.34, blue: 0.58)
    static let salonRed = Color(red: 0.70, green: 0.20, blue: 0.18)
}

#Preview {
    ContentView()
}
