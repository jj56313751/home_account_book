export default defineAppConfig({
  pages: [
    'pages/login/index',
    'pages/family/index',
    'pages/familySettings/index',
    'pages/index/index',
    'pages/scan/index',
    'pages/photo/index',
    'pages/voice/index',
    'pages/ledger/index',
    'pages/detail/index',
    'pages/reminders/index',
    'pages/transaction/index'
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#fff',
    navigationBarTitleText: '家庭智能物资台账',
    navigationBarTextStyle: 'black'
  },
  permission: {
    'scope.userLocation': {
      desc: '用于记录物品存放位置'
    }
  },
  requiredPrivateInfos: []
})
