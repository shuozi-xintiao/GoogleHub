!ifndef BUILD_UNINSTALLER
  !define MUI_FINISHPAGE_SHOWREADME
  !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "$(StarOffer)"
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION "ShowStarGift"
!endif

!macro customHeader
!ifndef BUILD_UNINSTALLER
  LangString StarOffer ${LANG_SIMPCHINESE} "去 GitHub 点 Star，领取神秘礼物"
  LangString StarOffer ${LANG_ENGLISH} "Star on GitHub for a mystery gift"
  LangString StarOffer ${LANG_JAPANESE} "GitHub でスターを贈って秘密のギフトを受け取る"
  LangString StarOffer ${LANG_KOREAN} "GitHub에 별을 주고 비밀 선물 받기"
  LangString StarOffer ${LANG_SPANISHINTERNATIONAL} "Estrella en GitHub y regalo sorpresa"
  LangString StarOffer ${LANG_FRENCH} "Étoile sur GitHub et cadeau mystère"
  LangString StarConfirm ${LANG_SIMPCHINESE} "已在 GitHub 点亮 Star，打开神秘礼物？"
  LangString StarConfirm ${LANG_ENGLISH} "Already starred on GitHub? Open your gift?"
  LangString StarConfirm ${LANG_JAPANESE} "スターを付けましたか？ ギフトを開きますか？"
  LangString StarConfirm ${LANG_KOREAN} "별을 눌렀나요? 선물을 열까요?"
  LangString StarConfirm ${LANG_SPANISHINTERNATIONAL} "¿Ya le diste una estrella? ¿Abrir el regalo?"
  LangString StarConfirm ${LANG_FRENCH} "Étoile ajoutée ? Ouvrir le cadeau ?"
  LangString StarReward ${LANG_SIMPCHINESE} "感谢你的 Star！$\r$\n特朗普问程序员：“我给你一颗 Star，能换什么？”$\r$\n“一个分支。”$\r$\n“太棒了！我一直想在 GitHub 开家分店。”"
  LangString StarReward ${LANG_ENGLISH} "Thanks for the Star!$\r$\nTrump asked a developer, “What do I get for one Star?”$\r$\n“A branch.”$\r$\n“Fantastic! I’ve always wanted a branch office on GitHub.”"
  LangString StarReward ${LANG_JAPANESE} "スターありがとう！$\r$\nトランプが開発者に「スターを一つあげたら何がもらえる？」$\r$\n「ブランチです」$\r$\n「最高だ！ GitHub に支店を出したかったんだ」"
  LangString StarReward ${LANG_KOREAN} "별을 주셔서 감사합니다!$\r$\n트럼프가 개발자에게 물었다. “별 하나 주면 뭘 받나요?”$\r$\n“브랜치 하나요.”$\r$\n“훌륭해요! GitHub에 지점을 열고 싶었거든요.”"
  LangString StarReward ${LANG_SPANISHINTERNATIONAL} "¡Gracias por tu estrella!$\r$\nTrump preguntó al programador: «¿Qué me das por una estrella?»$\r$\n«Una rama».$\r$\n«¡Genial! Siempre quise abrir una sucursal en GitHub»."
  LangString StarReward ${LANG_FRENCH} "Merci pour l’étoile !$\r$\nTrump demande au développeur : « Qu’est-ce que je gagne avec une étoile ? »$\r$\n« Une branche. »$\r$\n« Formidable ! Je voulais justement ouvrir une succursale sur GitHub. »"

  Function ShowStarGift
    ExecShell "open" "https://github.com/shuozi-xintiao/GoogleHub"
    MessageBox MB_YESNO|MB_DEFBUTTON2 "$(StarConfirm)" IDNO done
    MessageBox MB_OK "$(StarReward)"
    done:
  FunctionEnd
!endif
!macroend
