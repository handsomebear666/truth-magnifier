// game4 静态资源映射（经典脚本：路径相对于站点根目录，所有 HTML 页面均位于根目录）
// 头像与图标全部使用 assets/game4/img 下的新素材，音效使用 assets/game4/audio。
const asset = (path) => path;

const ASSETS = {
  AVATARS: {
    // 我 / 小满（社区青年志愿者，玩家）
    me: asset("assets/game4/img/me.png"),
    // 马姐（糖水摊主）
    majie: asset("assets/game4/img/majie.png"),
    // 老周（烧烤摊主）
    laozhou: asset("assets/game4/img/laozhou.png"),
    // 刘阿姨（广场舞队队长）
    liuayi: asset("assets/game4/img/liuayi.png"),
    // 阿宁（社区医院志愿者、营养方向实习生）
    aning: asset("assets/game4/img/aning.png"),
    // 小陈（社区网格员）
    xiaochen: asset("assets/game4/img/xiaochen.png"),
    // 李科长（街道办事处工作人员）：leke.png 尚未提供，暂用网格员头像兜底，
    // 等素材到位后把这里改成 assets/game4/img/leke.png 即可。
    leke: asset("assets/game4/img/xiaochen.png"),
    // 王叔叔（退休教师）
    wang: asset("assets/game4/img/wang.png"),
  },
  ICONS: {
    back: asset("assets/game4/img/icon_back.svg"),
    more: asset("assets/game4/img/icon_dots.svg"),
    search: asset("assets/game4/img/icon_search.svg"),
    voice_icon: asset("assets/game4/img/icon_voice.svg"),
    emoji_icon: asset("assets/game4/img/icon_emoji.svg"),
    plus_icon: asset("assets/game4/img/icon_plus.svg"),
    close: asset("assets/game4/img/icon_close.svg"),
    message: asset("assets/game4/img/icon_message.svg"),
    phone: asset("assets/game4/img/phone_icon.svg"),
    qrcode: asset("assets/game4/img/icon_qrcode.svg"),
    video: asset("assets/game4/img/icon_video_call.svg"),
  },
  AUDIO: {
    bgm: asset("assets/game4/audio/bgm.mp3"),
    message: asset("assets/game4/audio/message.mp3"),
    click: asset("assets/game4/audio/click.mp3"),
    confetti: asset("assets/game4/audio/confetti.mp3"),
  },
  // 关卡截图仍在设计中：留空字符串时 main.js 用文档文字渲染“截图占位板”，
  // 图片做好后把对应键值改成 assets/game4/img/shiwu.png 等即可自动切换为图片+热区模式。
  IMAGES: {
    shiwu: "",
    tongzhi: "",
    jietu: "",
  },
  // 真实图片到位后的三处破绽热区（百分比坐标，可再按成品图微调）。
  HOTSPOTS: {
    shiwu: [
      { left: 3, top: 31, width: 94, height: 33 },  // 恐吓词“中毒 / 一口致癌 / 一律不能吃 / 保命”
      { left: 3, top: 8, width: 94, height: 13 },   // 标题“食品局紧急提醒”+来源
      { left: 3, top: 66, width: 94, height: 20 },  // “西瓜+牛奶 / 鸡蛋和豆浆”
    ],
    tongzhi: [
      { left: 4, top: 40, width: 92, height: 14 },  // 收费主体“群管理办公室”
      { left: 4, top: 59, width: 92, height: 20 },  // 文号、日期、公章、链接
      { left: 4, top: 18, width: 92, height: 20 },  // 正文、适用范围、解释权
    ],
    jietu: [
      { left: 4, top: 62, width: 92, height: 12 },  // “内部消息、看完删除”
      { left: 4, top: 34, width: 92, height: 12 },  // “蓝色最高级红色预警”
      { left: 4, top: 78, width: 92, height: 18 },  // 发布时间、编号、发布人
    ],
  },
};
