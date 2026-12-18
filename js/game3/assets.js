// game3 静态资源映射（经典脚本：路径相对于站点根目录，所有 HTML 页面均位于根目录）
// 剧情图片 / 头像全部使用 game3/img 下的新素材，图标与音效沿用 game1/game2 已有素材
const asset = (path) => path;

const ASSETS = {
  AVATARS: {
    // 玩家本人：我 / 小澄（社区青年志愿者）
    me: asset("assets/game3/img/me.png"),
    // 刘姨（银发大学班长）
    aunt: asset("assets/game3/img/liuyi.png"),
    // 老周（退休电工）
    uncle: asset("assets/game3/img/laozhou.png"),
    // 梅姨（广场舞队领队）
    aunt_zhang: asset("assets/game3/img/meiyi.png"),
  },
  ICONS: {
    back: asset("assets/game1/img/back.svg"),
    more: asset("assets/game1/img/more.svg"),
    voice_icon: asset("assets/game1/img/voice-icon.svg"),
    emoji_icon: asset("assets/game1/img/emoji-icon.svg"),
    plus_icon: asset("assets/game1/img/plus-icon.svg"),
    oa_icon: asset("assets/game3/img/touxiang.png"),
    search: asset("assets/game2/img/icon_search.svg"),
  },
  COVERS: {
    article_cover: asset("assets/game3/img/liliaoyi.png"),
  },
  AUDIO: {
    bgm: asset("assets/game3/audio/bgm.mp3"),
    message: asset("assets/game3/audio/message.mp3"),
    click: asset("assets/game3/audio/click.mp3"),
    confetti: asset("assets/game3/audio/confetti.mp3"),
  },
  IMAGES: {
    oa_icon: asset("assets/game3/img/touxiang.png"),
    // 患者前后对比图（需框选顶部血压文字）
    duibi: asset("assets/game3/img/duibi.png"),
    patient_compare: asset("assets/game3/img/duibi.png"),
    // “专家介绍”截图（第二关多选核查配图）
    expert: asset("assets/game3/img/zhuanjia.png"),
    zhuanjia: asset("assets/game3/img/zhuanjia.png"),
    // 理疗仪包装盒（文章配图 + 第三关开场图）
    liliaoyi: asset("assets/game3/img/liliaoyi.png"),
    // 专利检索截图（需框选红框位置）
    patent: asset("assets/game3/img/zhuanli.png"),
    // 药监局查询结果截图
    device: asset("assets/game3/img/yaojianju.png"),
  },

  // 图片热区（百分比坐标，来自 duibi1.png / zhuanli1.png 上标注的红框）
  // duibi：顶部一行血压文字 x≈1%~82% y≈0.7%~10.8%（中心 41%,6%）
  // zhuanli：两个红框，上框 x≈31.5%~100% y≈34.2%~45.8%，下框 x≈31.7%~100% y≈85.4%~98.6%
  HOTSPOTS: {
    duibi: [
      { left: 1, top: 0.7, width: 81, height: 10.5 },
    ],
    zhuanli: [
      { left: 31.5, top: 34.2, width: 68.5, height: 11.6 },
      { left: 31.7, top: 85.4, width: 68.3, height: 13.2 },
    ],
  },

  // 每张热区图代表几处破绽（专利图虽画了两个红框，但同属“外观设计说明”这一处破绽）
  HOTSPOT_FLAWS: {
    duibi: 1,
    zhuanli: 1,
  },
};
