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
    // 街道办小陈（社区网格员）
    xiaochen: asset("assets/game4/img/xiaochen.png"),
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
  // 三张关卡截图（已到位）。main.js 检测到图片链接后自动切换为“图片 + 热区”模式；
  // 若某张图暂时缺失，把对应键改成 "" 即可回退到文字占位板。
  IMAGES: {
    shiwu: asset("assets/game4/img/shiwu.png"),
    tongzhi: asset("assets/game4/img/tongzhi.png"),
    jietu: asset("assets/game4/img/jietu.png"),
  },
  // 热区坐标来自标注版 shiwu1 / tongzhi1 / jietu1 的像素级测量（百分比，相对整图）。
  // 每项含 flaw（对应 story.js 的破绽 id）；点击热区后该处出现红框（参照 game2 的 flaw-exposed）。
  // 同一 flaw 可有多个热区（jietu 的“内部消息 / 看完删除”是同一处破绽，拆成两块标注）。
  HOTSPOTS: {
    // 原图 1600x2848：三个红框（标题 / 恐吓词+食物相克 / 来源行）
    shiwu: [
      { flaw: "subject", left: 16.25, top: 5.54, width: 32.81, height: 9.0 },   // “食品局紧急提醒”标题
      { flaw: "scare", left: 2.5, top: 25.88, width: 95.44, height: 57.76 },    // 西瓜牛奶中毒 / 隔夜菜致癌 / 凉拌菜 / 鸡蛋豆浆
      { flaw: "source", left: 28.25, top: 93.43, width: 44.0, height: 5.66 },   // “来源：健康养生精选”
    ],
    // 原图 2481x1704：四个红框（标题+文号 / 收费主体 / 解释权+私下转账 / 公章日期）
    // 按用户重新标注的 tongzhi_副本.png 重新像素级测量；新框之间不再相互重叠。
    tongzhi: [
      { flaw: "title", left: 32.85, top: 6.46, width: 34.38, height: 20.25 },   // 标题“紧急通知”+ 文号“梧邻发（2026）第08号”
      { flaw: "subject", left: 12.62, top: 57.9, width: 58.28, height: 3.0 }, // “本次收费由…临时工作群管理办公室统一负责”
      { flaw: "scope", left: 12.62, top: 63.6, width: 72.55, height: 4.0 },   // “最终解释权…私下联系群主办理”（与上一框留间距，避免红框外扩后重叠）
      { flaw: "document", left: 67.11, top: 71.24, width: 17.33, height: 25.23 },// 公章 + “2026年9月10日”
    ],
    // 原图 780x630：四处荧光笔标注；③④ 属同一处破绽 inside
    jietu: [
      { flaw: "time", left: 17.82, top: 35.08, width: 49.87, height: 6.98 },    // ① “X市气象台值班室内部通知”
      { flaw: "level", left: 38.21, top: 57.46, width: 33.85, height: 5.56 },   // ② “蓝色最高级红色预警”
      { flaw: "inside", left: 47.44, top: 72.54, width: 20.51, height: 5.4 },   // ③ “这是内部消息”
      { flaw: "inside", left: 18.85, top: 80.32, width: 52.56, height: 12.7 },  // ④ “看完请立刻删除，不要外传”（含末行“传！”）
    ],
  },
};
