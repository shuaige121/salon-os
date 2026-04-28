import { defineConfig } from 'vitepress'

const zhSidebar = [
  {
    text: '💰 收银员 Cashier',
    collapsed: false,
    items: [
      { text: '概览', link: '/zh-CN/cashier/' },
      { text: '第一天入职', link: '/zh-CN/cashier/onboarding' },
      { text: '日常工作流程', link: '/zh-CN/cashier/daily-workflow' },
      { text: '常见问题 FAQ', link: '/zh-CN/cashier/faq' },
      { text: '应急处理', link: '/zh-CN/cashier/emergency' },
    ],
  },
  {
    text: '✂️ 美发师 Stylist',
    collapsed: true,
    items: [
      { text: '概览', link: '/zh-CN/stylist/' },
      { text: '第一天入职', link: '/zh-CN/stylist/onboarding' },
      { text: '日常工作流程', link: '/zh-CN/stylist/daily-workflow' },
      { text: '常见问题 FAQ', link: '/zh-CN/stylist/faq' },
      { text: '应急处理', link: '/zh-CN/stylist/emergency' },
    ],
  },
  {
    text: '💆 技师 Therapist',
    collapsed: true,
    items: [
      { text: '概览', link: '/zh-CN/therapist/' },
      { text: '第一天入职', link: '/zh-CN/therapist/onboarding' },
      { text: '日常工作流程', link: '/zh-CN/therapist/daily-workflow' },
      { text: '常见问题 FAQ', link: '/zh-CN/therapist/faq' },
      { text: '应急处理', link: '/zh-CN/therapist/emergency' },
    ],
  },
  {
    text: '🏪 店长 Store Manager',
    collapsed: true,
    items: [
      { text: '概览', link: '/zh-CN/store-manager/' },
      { text: '第一天入职', link: '/zh-CN/store-manager/onboarding' },
      { text: '日常工作流程', link: '/zh-CN/store-manager/daily-workflow' },
      { text: '常见问题 FAQ', link: '/zh-CN/store-manager/faq' },
      { text: '应急处理', link: '/zh-CN/store-manager/emergency' },
    ],
  },
  {
    text: '🏢 总部行政 HQ Admin',
    collapsed: true,
    items: [
      { text: '概览', link: '/zh-CN/hq-admin/' },
      { text: '第一天入职', link: '/zh-CN/hq-admin/onboarding' },
      { text: '日常工作流程', link: '/zh-CN/hq-admin/daily-workflow' },
      { text: '常见问题 FAQ', link: '/zh-CN/hq-admin/faq' },
      { text: '应急处理', link: '/zh-CN/hq-admin/emergency' },
    ],
  },
  {
    text: '🎓 学徒 Apprentice',
    collapsed: true,
    items: [
      { text: '概览', link: '/zh-CN/apprentice/' },
      { text: '第一天入职', link: '/zh-CN/apprentice/onboarding' },
      { text: '日常工作流程', link: '/zh-CN/apprentice/daily-workflow' },
      { text: '常见问题 FAQ', link: '/zh-CN/apprentice/faq' },
      { text: '应急处理', link: '/zh-CN/apprentice/emergency' },
    ],
  },
]

const enSidebar = [
  {
    text: '💰 Cashier',
    collapsed: false,
    items: [
      { text: 'Overview', link: '/en/cashier/' },
      { text: 'Day 1 Onboarding', link: '/en/cashier/onboarding' },
      { text: 'Daily Workflow', link: '/en/cashier/daily-workflow' },
      { text: 'FAQ', link: '/en/cashier/faq' },
      { text: 'Emergency Procedures', link: '/en/cashier/emergency' },
    ],
  },
  {
    text: '✂️ Stylist',
    collapsed: true,
    items: [
      { text: 'Overview', link: '/en/stylist/' },
      { text: 'Day 1 Onboarding', link: '/en/stylist/onboarding' },
      { text: 'Daily Workflow', link: '/en/stylist/daily-workflow' },
      { text: 'FAQ', link: '/en/stylist/faq' },
      { text: 'Emergency Procedures', link: '/en/stylist/emergency' },
    ],
  },
  {
    text: '💆 Therapist',
    collapsed: true,
    items: [
      { text: 'Overview', link: '/en/therapist/' },
      { text: 'Day 1 Onboarding', link: '/en/therapist/onboarding' },
      { text: 'Daily Workflow', link: '/en/therapist/daily-workflow' },
      { text: 'FAQ', link: '/en/therapist/faq' },
      { text: 'Emergency Procedures', link: '/en/therapist/emergency' },
    ],
  },
  {
    text: '🏪 Store Manager',
    collapsed: true,
    items: [
      { text: 'Overview', link: '/en/store-manager/' },
      { text: 'Day 1 Onboarding', link: '/en/store-manager/onboarding' },
      { text: 'Daily Workflow', link: '/en/store-manager/daily-workflow' },
      { text: 'FAQ', link: '/en/store-manager/faq' },
      { text: 'Emergency Procedures', link: '/en/store-manager/emergency' },
    ],
  },
  {
    text: '🏢 HQ Admin',
    collapsed: true,
    items: [
      { text: 'Overview', link: '/en/hq-admin/' },
      { text: 'Day 1 Onboarding', link: '/en/hq-admin/onboarding' },
      { text: 'Daily Workflow', link: '/en/hq-admin/daily-workflow' },
      { text: 'FAQ', link: '/en/hq-admin/faq' },
      { text: 'Emergency Procedures', link: '/en/hq-admin/emergency' },
    ],
  },
  {
    text: '🎓 Apprentice',
    collapsed: true,
    items: [
      { text: 'Overview', link: '/en/apprentice/' },
      { text: 'Day 1 Onboarding', link: '/en/apprentice/onboarding' },
      { text: 'Daily Workflow', link: '/en/apprentice/daily-workflow' },
      { text: 'FAQ', link: '/en/apprentice/faq' },
      { text: 'Emergency Procedures', link: '/en/apprentice/emergency' },
    ],
  },
]

export default defineConfig({
  title: 'Salon OS · Help Center',
  description: 'Operations manual for all 6 roles',

  srcDir: 'content',
  ignoreDeadLinks: true,

  locales: {
    'zh-CN': {
      label: '中文',
      lang: 'zh-CN',
      link: '/zh-CN/',
      themeConfig: {
        nav: [
          { text: '首页', link: '/zh-CN/' },
          { text: 'English', link: '/en/' },
        ],
        sidebar: { '/zh-CN/': zhSidebar },
        footer: {
          message: 'Salon OS 帮助中心',
          copyright: '版本 v0.1 · 2026-04',
        },
      },
    },
    en: {
      label: 'English',
      lang: 'en',
      link: '/en/',
      themeConfig: {
        nav: [
          { text: 'Home', link: '/en/' },
          { text: '中文', link: '/zh-CN/' },
        ],
        sidebar: { '/en/': enSidebar },
        footer: {
          message: 'Salon OS Help Center',
          copyright: 'Version v0.1 · 2026-04',
        },
      },
    },
  },

  themeConfig: {
    search: {
      provider: 'local',
    },
  },
})
