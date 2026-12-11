import { createStockMarket, gameStocks } from './stock-market.js';
import 'dotenv/config';
import {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, ChannelType,
  PermissionFlagsBits, EmbedBuilder, AttachmentBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle
} from 'discord.js';
import { createReadStream, existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { COSMETIC_SLOTS, cosmeticCatalog, cosmeticById, defaultAppearance } from './game-data/cosmetics.js';
import { WEB_GAME_VERSION, WEB_GAME_MODULES, WEB_TRANSPORT_TYPES, WEB_GARAGE_GROUPS, summarizeWebAssets } from './game-data/web-game.js';
import { WEB_REAL_ESTATE_MAX_LEVEL, WEB_REAL_ESTATE_PLOTS, WEB_REAL_ESTATE_BUILDINGS, WEB_REAL_ESTATE_EVENTS, WEB_CITY_SIZE, WEB_CITY_TICK_MS, WEB_CITY_TOOLS, createWebCityTiles, webCityStats, webRealEstateUpgradeCost, webRealEstateRevenue } from './game-data/web-real-estate.js';

const execFileAsync=promisify(execFile);

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const STARTING = Number(process.env.STARTING_COINS || 1000);
const MIN_BET = Number(process.env.MIN_BET || 10);
const LOAN_LIMIT = 100_000_000;
const LOAN_BASE_LIMIT = 100_000;
const LOAN_DAILY_INTEREST_RATE = Number(process.env.LOAN_DAILY_INTEREST_RATE || 0.02);
const TEAM_HEIST_PREP_FEE = Number(process.env.TEAM_HEIST_PREP_FEE || 3000);
const TEAM_HEIST_INFORMANT_REWARD = Number(process.env.TEAM_HEIST_INFORMANT_REWARD || 5000);
const SOLO_HEIST_REWARD = Number(process.env.SOLO_HEIST_REWARD || 40000);
const TEAM_HEIST_MEMBER_REWARD = Number(process.env.TEAM_HEIST_MEMBER_REWARD || 110000);
const TEAM_HEIST_TEAMMATE_BONUS = Number(process.env.TEAM_HEIST_TEAMMATE_BONUS || 5000);
const TEAM_HEIST_POLICE_BASE_REWARD = Number(process.env.TEAM_HEIST_POLICE_BASE_REWARD || 30000);
const TEAM_HEIST_POLICE_POOL_RATE = Number(process.env.TEAM_HEIST_POLICE_POOL_RATE || 0.30);
const TEAM_HEIST_MEMBER_CHANCE_BONUS = Number(process.env.TEAM_HEIST_MEMBER_CHANCE_BONUS || 10);
const TEAM_HEIST_SUCCESS_RATE_CAP = Number(process.env.TEAM_HEIST_SUCCESS_RATE_CAP || 65);
const TEAM_HEIST_POLICE_WEAPON_PRESSURE_CAP = Number(process.env.TEAM_HEIST_POLICE_WEAPON_PRESSURE_CAP || 18);
const TEAM_HEIST_POLICE_MEMBER_PRESSURE = Number(process.env.TEAM_HEIST_POLICE_MEMBER_PRESSURE || 2);
const HEIST_HEAT_MAX = Number(process.env.HEIST_HEAT_MAX || 5);
const HEIST_HEAT_CHANCE_PENALTY = Number(process.env.HEIST_HEAT_CHANCE_PENALTY || 1);
const HEIST_HEAT_LOOT_BONUS = Number(process.env.HEIST_HEAT_LOOT_BONUS || 0.03);
const HEIST_PUSH_LOOT_MULTIPLIER = Number(process.env.HEIST_PUSH_LOOT_MULTIPLIER || 1.25);
const HEIST_PUSH_CHANCE_PENALTY = Number(process.env.HEIST_PUSH_CHANCE_PENALTY || 6);
const TEAM_HEIST_POLICE_CONFRONT_PRESSURE = Number(process.env.TEAM_HEIST_POLICE_CONFRONT_PRESSURE || 2);
const TEAM_HEIST_POLICE_REINFORCE_PRESSURE = Number(process.env.TEAM_HEIST_POLICE_REINFORCE_PRESSURE || 3);
const SOLO_HEIST_DEFAULT_BASE_CHANCE = Number(process.env.SOLO_HEIST_DEFAULT_BASE_CHANCE || 35);
const BLACK_MARKET_AUCTION_DURATION_MS = 12*60*60*1000;
const BLACK_MARKET_AUCTION_EXTENSION_MS = 60*1000;
const BLACK_MARKET_MIN_BID = 10_000;
const BLACK_MARKET_COMMISSION_RATE = 0.10;
const WANTED_SCORE_PER_SOLO_HEIST = 15;
const WANTED_SCORE_PER_TEAM_HEIST = 10;
const WANTED_MAX_SCORE = 100;
const WANTED_MAX_BOUNTY = 2_000_000;
const BOUNTY_HUNT_COOLDOWN_MS = 10*60*1000;
const ACTIVITY_PUBLIC_URL = String(process.env.ACTIVITY_PUBLIC_URL || '').replace(/\/$/,'');
const ACTIVITY_API_PORT = Number(process.env.ACTIVITY_API_PORT || 8787);
const ACTIVITY_SIGNING_SECRET = process.env.ACTIVITY_SIGNING_SECRET || '';
const ACTIVITY_BACKEND_SECRET = process.env.ACTIVITY_BACKEND_SECRET || '';
const CHARACTER_STYLE_SYSTEM_ENABLED = String(process.env.CHARACTER_STYLE_SYSTEM_ENABLED || 'true').toLowerCase()!=='false';
const PLAYER_TRANSFER_FEE_RATE = 0.02;
const PLAYER_TRANSFER_MIZI_CHANCE = 0.05;
const PLAYER_TRANSFER_EXTRA_ZERO_CHANCE = 0.05;
const ALL_IN_HERO_PAYOUT_MULTIPLIER = 2;
const K_CAR_WASH_BASE_REWARD = 12_000;
const K_CAR_WASH_SCRATCH_CHANCE = 0.10;
const K_CAR_WASH_SCRATCH_COMPENSATION = 20_000;
const GAMBLER_ROLE_NAME=String(process.env.GAMBLER_ROLE_NAME||'🎰｜賭徒').trim().slice(0,100)||'🎰｜賭徒';
const BURGLARY_BASE_SUCCESS_RATE = 0.15;
const BURGLARY_MEMBER_SUCCESS_BONUS = 0.05;
const BURGLARY_MAX_SUCCESS_RATE = 0.30;
const ECONOMY_SINK_LABELS={
  asset_purchase:'房地產／永久資產',
  asset_rental:'套房／限時租賃',
  property_registration:'房地產公司註冊費',
  property_operation:'房地產營運成本',
  property_maintenance:'房地產維護與保險',
  property_license:'房地產營業牌照續期',
  property_upgrade:'房地產升級',
  shop:'食物與商城',
  medical:'醫療費用',
  heist_weapon:'搶劫槍枝',
  heist_ammo:'搶劫彈藥',
  heist_prep:'搶劫準備費',
  heist_tactical:'搶劫戰術耗材',
  hideout_upgrade:'藏身處升級',
  pet_shop:'寵物與寵物用品',
  vehicle_mod:'載具改裝',
  airline_registration:'航空公司註冊費',
  airline_operation:'航空公司航線營運成本',
  airline_slot:'航空公司額外機位',
  transport_registration:'交通公司行號註冊費',
  transport_operation:'交通事業營運成本',
  transport_maintenance:'交通事業維修費',
  transport_insurance:'交通事業保險費',
  transport_license:'交通公司牌照續期',
  transport_strike_resolution:'交通事業員工罷工協調費',
  enterprise_upgrade:'交通企業升級',
  auction_payment:'限時資產拍賣得標款',
  black_market_commission:'黑市拍賣手續費',
  train_blind_box:'列車盲盒',
  shipping_blind_box:'船運盲盒',
  cosmetic_purchase:'個人造型商城',
  career_contract_fee:'賭城生涯合約保證金',
  transfer_fee:'玩家轉帳手續費'
};
const ECONOMY_TRANSFER_KINDS=new Set(['asset_trade','market_purchase','market_sale','theft','pvp_wager','wager_return','casino_vault_heist','player_transfer','auction_bid_escrow','auction_bid_refund','auction_legacy_refund','auction_singleton_refund','black_market_bid_escrow','black_market_bid_refund','black_market_sale','bounty_forfeit','bounty_reward']);
const BASE_STAMINA = 800;
const CAREER_REPUTATION_LEVELS=[0,100,250,500,1000,2000];
const careerDistricts={
  harbor:{name:'外港商業區',emoji:'⚓',description:'港口、物流與跨境運輸中心'},
  lisboa:{name:'葡京娛樂區',emoji:'🎰',description:'賭場、飯店與高額貴賓服務區'},
  taipa:{name:'氹仔觀光區',emoji:'🏨',description:'大型房產、會展與觀光活動區'},
  coloane:{name:'路環後勤區',emoji:'🌿',description:'倉儲、補給與低風險委託區'},
  underworld:{name:'地下賭城',emoji:'🌑',description:'高風險、高報酬的灰色委託區'}
};
const careerContractCatalog={
  vip_night_transfer:{name:'黑金貴賓夜間接送',emoji:'🚘',cycle:'daily',district:'lisboa',assetCategories:['汽車','客運巴士','飛行器'],stamina:25,fee:12000,reward:48000,reputation:18,baseSuccess:74,description:'在不驚動媒體的情況下，把神秘貴賓安全送抵黑金套房。'},
  harbor_cold_chain:{name:'外港冷鏈緊急調度',emoji:'📦',cycle:'daily',district:'harbor',assetCategories:['卡車','列車','郵輪'],stamina:28,fee:15000,reward:62000,reputation:20,baseSuccess:70,description:'冷藏貨櫃即將逾時，必須重新安排陸海運載具完成交接。'},
  taipa_property_patrol:{name:'氹仔豪宅夜間巡檢',emoji:'🏢',cycle:'daily',district:'taipa',assetCategories:['房地產','汽車','武器'],stamina:22,fee:10000,reward:45000,reputation:17,baseSuccess:76,description:'處理租戶投訴、設備異常與可疑人士，維持豪宅營運品質。'},
  coloane_supply_run:{name:'路環山道補給任務',emoji:'🛵',cycle:'daily',district:'coloane',assetCategories:['機車','汽車','卡車'],stamina:18,fee:8000,reward:35000,reputation:14,baseSuccess:80,description:'沿著山道將醫療與餐飲補給送往偏遠據點。'},
  casino_security_escort:{name:'賭場籌碼武裝護送',emoji:'🛡️',cycle:'daily',district:'lisboa',assetCategories:['武器','汽車','飛行器'],stamina:32,fee:22000,reward:90000,reputation:24,baseSuccess:66,description:'護送高額籌碼穿越娛樂區，沿途可能遭遇攔截。'},
  underworld_exchange:{name:'地下賭城秘密交割',emoji:'🕶️',cycle:'daily',district:'underworld',assetCategories:['武器','汽車','機車'],stamina:40,fee:45000,reward:180000,reputation:32,baseSuccess:56,description:'在地下賭城完成一筆不留下帳務痕跡的高風險交割。'},
  golden_weekend:{name:'黃金週末全城接待',emoji:'👑',cycle:'weekly',district:'lisboa',assetCategories:['房地產','汽車','飛行器'],stamina:75,fee:220000,reward:900000,reputation:95,baseSuccess:64,description:'連續承辦一整週的高額玩家接待、住宿與交通調度。'},
  bay_supply_chain:{name:'大灣區聯合供應鏈',emoji:'🌉',cycle:'weekly',district:'harbor',assetCategories:['卡車','列車','郵輪'],stamina:80,fee:260000,reward:1050000,reputation:105,baseSuccess:61,description:'整合鐵路、貨運與船運，維持整週跨境物資供應。'},
  taipa_expo:{name:'氹仔國際博覽週',emoji:'🎪',cycle:'weekly',district:'taipa',assetCategories:['房地產','客運巴士','汽車'],stamina:70,fee:180000,reward:820000,reputation:90,baseSuccess:68,description:'統籌展館、住房與接駁車隊，接待來自各地的參展團隊。'},
  underworld_sweep:{name:'地下賭城黑名單清掃',emoji:'🔥',cycle:'weekly',district:'underworld',assetCategories:['武器','汽車','機車'],stamina:100,fee:500000,reward:2200000,reputation:140,baseSuccess:48,description:'追查一整週的作弊集團線索，最終突入地下據點完成清掃。'},
  city_grand_tour:{name:'澳門全境尊榮巡禮',emoji:'🌆',cycle:'weekly',district:'coloane',assetCategories:['汽車','客運巴士','飛行器','郵輪'],stamina:65,fee:150000,reward:700000,reputation:80,baseSuccess:72,description:'規劃橫跨外港、氹仔與路環的高端旅遊行程。'}
};
const assetPath=name=>resolve(process.cwd(),'assets',name);
const CHARACTER_STYLE_ROOT=resolve(process.cwd(),'data','appearance-styles');
mkdirSync(CHARACTER_STYLE_ROOT,{recursive:true});
const petCatalog={
  golden_retriever:{name:'黃金獵犬｜阿金',emoji:'🐕',price:18000,image:'pets/golden_retriever.jpg',petType:'dog',bonusType:'work',bonusValue:0.05,bonusText:'工作收入最高 +5%',description:'熱情可靠的工作夥伴，心情越好，工作收入加成越高。'},
  siamese_cat:{name:'暹羅貓｜小藍',emoji:'🐈',price:22000,image:'pets/siamese_cat.jpg',petType:'cat',bonusType:'casino',bonusValue:0.03,bonusText:'賭場獲勝派彩最高 +3%',description:'神祕又機靈的幸運夥伴，會替贏牌帶來一點好運。'},
  british_shorthair:{name:'英國短毛貓｜銀寶',emoji:'🐱',price:26000,image:'pets/british_shorthair.jpg',petType:'cat',bonusType:'discount',bonusValue:0.05,bonusText:'體力商城折扣最高 5%',description:'沉穩精打細算的陪伴夥伴，能在體力商城取得小幅折扣。'},
  black_labrador:{name:'黑色拉布拉多｜小黑',emoji:'🐕‍🦺',price:30000,image:'pets/black_labrador.jpg',petType:'dog',bonusType:'stamina',bonusValue:10,bonusText:'每日體力上限最高 +10',description:'活力充沛的冒險夥伴，陪伴時可提高每日體力上限。'},
  siberian_husky:{name:'西伯利亞哈士奇｜暴風',emoji:'🐺',price:16000,image:'pets/siberian_husky.jpg',petType:'dog',bonusType:'work',bonusValue:0.04,bonusText:'工作收入最高 +4%',description:'精力旺盛又喜歡搗蛋的工作同伴，會陪你完成每天的賺錢活動。'},
  tabby_cat:{name:'虎斑貓｜阿虎',emoji:'🐈',price:17000,image:'pets/tabby_cat.jpg',petType:'cat',bonusType:'casino',bonusValue:0.02,bonusText:'賭場獲勝派彩最高 +2%',description:'觀察力敏銳的沉著夥伴，陪伴時會帶來一點牌桌好運。'},
  pomeranian:{name:'博美犬｜小猛',emoji:'🐕',price:19000,image:'pets/pomeranian.jpg',petType:'dog',bonusType:'discount',bonusValue:0.04,bonusText:'體力商城折扣最高 4%',description:'外表可愛、精打細算的購物夥伴，與警犬猛博美不是同一隻。'},
  minecraft_wolf:{name:'麥塊狼｜方塊',emoji:'🐺',price:32000,image:'pets/minecraft_wolf.gif',petType:'dog',rarity:'稀有',bonusType:'heist',bonusValue:3,bonusText:'搶劫成功率最高 +3%',description:'從方塊世界來到賭場的忠實狼夥伴，同行時會協助偵查撤退路線，提高搶劫成功率。'},
  vanilla_catgirl:{name:'稀有貓娘｜香草',emoji:'🐾',price:24000,image:'pets/vanilla_catgirl.jpg',petType:'cat',bonusType:'stamina',bonusValue:8,bonusText:'每日體力上限最高 +8',description:'稀有的貓娘陪伴同伴，同行時能讓冒險生活更有精神。'},
  scarlet_macaw:{name:'金剛鸚鵡｜烈焰',emoji:'🦜',price:28000,image:'pets/scarlet_macaw.png',petType:'bird',bonusType:'casino',bonusValue:0.03,bonusText:'賭場獲勝派彩最高 +3%',description:'華麗聰明的金剛鸚鵡，同行時會用響亮的叫聲替主人帶來牌桌好運。'},
  cockatiel:{name:'玄鳳鸚鵡｜啾啾',emoji:'🦜',price:15000,image:'pets/cockatiel.jpg',petType:'bird',bonusType:'casino',bonusValue:0.02,bonusText:'賭場獲勝派彩最高 +2%',description:'活潑愛說話的玄鳳鸚鵡，陪伴時會在牌桌旁替主人加油。'},
  african_grey_parrot:{name:'非洲灰鸚鵡｜教授',emoji:'🦜',price:27000,petType:'bird',bonusType:'work',bonusValue:0.05,bonusText:'工作收入最高 +5%',description:'聰明沉著、擅長模仿人聲的灰鸚鵡，會在工作時提醒主人抓住賺錢機會。'},
  budgerigar:{name:'虎皮鸚鵡｜豆豆',emoji:'🐦',price:12000,petType:'bird',bonusType:'discount',bonusValue:0.03,bonusText:'體力商城折扣最高 3%',description:'小巧活潑的虎皮鸚鵡，陪主人逛商城時總能找到划算的補給品。'},
  snowy_owl:{name:'雪鴞｜白夜',emoji:'🦉',price:30000,petType:'bird',bonusType:'stamina',bonusValue:10,bonusText:'每日體力上限最高 +10',description:'安靜可靠的雪鴞，會在夜晚守護主人，讓每天的冒險更有精神。'},
  fat_myna:{name:'肥八哥｜八寶',emoji:'🐦‍⬛',price:88000,image:'pets/fat_myna.jpg',petType:'bird',rarity:'傳說',hungerMultiplier:1.5,bonuses:{casino:0.05,heist:5},bonusText:'賭場獲勝派彩最高 +5%｜搶劫成功率最高 +5%',description:'圓滾滾的傳說級八哥，食量是一般鳥類的 1.5 倍。只要維持好心情，牠就會替主人帶來強大幸運與搶劫加成。'},
  orange_tabby:{name:'橘貓｜橘寶',emoji:'🐈',price:14000,image:'pets/orange_tabby.jpg',petType:'cat',bonusType:'stamina',bonusValue:6,bonusText:'每日體力上限最高 +6',description:'貪吃又親人的橘貓，安心的陪伴能讓主人每天多保留一些體力。'},
  shiba_inu:{name:'柴犬｜旺財',emoji:'🐕',price:188000,image:'pets/shiba_inu_lucky_guardian.png',petType:'dog',rarity:'稀有',bonusType:'work',bonusValue:0.06,bonusText:'工作收入最高 +6%',description:'穿著黑金禮賓背心的招財柴犬。保持好心情時，會陪主人巡視工作場所並提高合法工作收入。'},
  ragdoll_cat:{name:'布偶貓｜星砂',emoji:'🐈',price:320000,image:'pets/ragdoll_cat_starlight.png',petType:'cat',rarity:'稀有',bonusType:'discount',bonusValue:0.06,bonusText:'體力商城折扣最高 6%',description:'擁有星砂藍眼的優雅布偶貓，最會在商城裡找到划算補給，陪伴時可提高體力商城折扣。'},
  white_java_sparrow:{name:'白文鳥｜麻糬',emoji:'🐦',price:888000,image:'pets/white_java_sparrow_mochi.png',petType:'bird',rarity:'傳說',hungerMultiplier:1.2,bonuses:{casino:0.04,heist:4},bonusText:'賭場獲勝派彩最高 +4%｜搶劫成功率最高 +4%',description:'白羽、粉喙、圓滾滾的傳說級白文鳥，和八哥是不同鳥種。食量是一般鳥類的 1.2 倍，保持好心情時能同時帶來牌桌幸運與撤退直覺。'},
  aurora_samoyed:{name:'極光雪原犬｜北辰',emoji:'🐕‍🦺',price:5550000,image:'pets/aurora_samoyed_northstar.png',petType:'dog',rarity:'異界限定',hungerMultiplier:1.5,bonuses:{heist:6,stamina:12},bonusText:'搶劫成功率最高 +6%｜每日體力上限最高 +12',description:'披著極地探險披肩的雪原犬，能在極光與暴雪間嗅出安全撤退路線。每日心情消耗為一般犬類的 1.5 倍，維持好心情時會同時強化搶劫直覺與體力。'},
  neon_hacker_cat:{name:'霓虹駭客貓｜零號',emoji:'🐈‍⬛',price:6660000,image:'pets/neon_hacker_cat_zero.png',petType:'cat',rarity:'異界限定',hungerMultiplier:1.6,bonuses:{casino:0.07,work:0.06},bonusText:'賭場獲勝派彩最高 +7%｜工作收入最高 +6%',description:'潛伏在霓虹賭城資料網中的黑貓，青藍雙眼能破解牌桌節奏並找出高報酬差事。每日心情消耗為一般貓類的 1.6 倍。'},
  abyssal_glass_macaw:{name:'琉璃深海鸚｜潮汐',emoji:'🦜',price:7770000,image:'pets/abyssal_glass_macaw_tide.png',petType:'bird',rarity:'異界限定',hungerMultiplier:1.7,bonuses:{stamina:18,discount:0.08},bonusText:'每日體力上限最高 +18｜體力商城折扣最高 8%',description:'羽梢如琉璃般通透的深海金剛鸚鵡，會在珊瑚聖堂中替主人尋回珍稀補給。每日心情消耗為一般鳥類的 1.7 倍。'},
  royal_vault_doberman:{name:'皇家金庫杜賓｜赫利俄斯',emoji:'🐕‍🦺',price:18800000,image:'pets/royal_vault_doberman_helios.png',petType:'dog',rarity:'尊榮典藏',hungerMultiplier:2,bonuses:{heist:9,stamina:25},bonusText:'搶劫成功率最高 +9%｜每日體力上限最高 +25',description:'鎮守皇家金庫的黑金杜賓，能在警報與暗門之間辨識最安全的撤離時機。尊榮守衛需要細緻照料，每日心情消耗為一般犬類的 2 倍。'},
  diamond_panther:{name:'鑽冕黑豹｜薇塔',emoji:'🐈‍⬛',price:22200000,image:'pets/diamond_panther_vita.png',petType:'cat',rarity:'尊榮典藏',hungerMultiplier:2.1,bonuses:{casino:0.11,work:0.09},bonusText:'賭場獲勝派彩最高 +11%｜工作收入最高 +9%',description:'徘徊於鑽石貴賓廳的黑豹，能精準感知牌局節奏與高價委託。每日心情消耗為一般貓類的 2.1 倍，心情不足時不提供任何加成。'},
  skyway_albatross:{name:'天穹航路信天翁｜奧德賽',emoji:'🕊️',price:24800000,image:'pets/skyway_albatross_odyssey.png',petType:'bird',rarity:'尊榮典藏',hungerMultiplier:2,bonuses:{transport:0.12,stamina:18},bonusText:'五類交通營收最高 +12%｜每日體力上限最高 +18',description:'跨越雲海與航路星圖的導航信天翁，會替所有交通事業挑選最有利的貨流與客流。每日心情消耗為一般鳥類的 2 倍。'},
  jade_manor_fox:{name:'翡翠莊園狐｜玉衡',emoji:'🦊',price:28800000,image:'pets/jade_manor_fox_yuheng.png',petType:'dog',rarity:'尊榮典藏',hungerMultiplier:2.2,bonuses:{property:0.12,discount:0.1},bonusText:'房地產營收最高 +12%｜體力商城折扣最高 10%',description:'棲息於翡翠莊園的銀狐，擅長辨識租客需求與稀有補給時機。每日心情消耗為一般犬類的 2.2 倍，必須維持同行與良好心情。'},
  infernal_cerberus:{name:'冥獄三頭犬｜刻耳柏洛斯',emoji:'🐺',price:6660000,image:'pets/infernal_cerberus.png',petType:'dog',rarity:'地獄神話',hungerMultiplier:2,bonuses:{heist:7,stamina:15},bonusText:'搶劫成功率最高 +7%｜每日體力上限最高 +15',description:'鎮守黑曜金庫的三首獄犬，能同時監視三條撤退路線。食量是一般犬類的 2 倍，保持好心情時會提高搶劫成功率與每日體力上限。'},
  lava_hellcat:{name:'熔岩獄貓｜燼瞳',emoji:'🐈‍⬛',price:4440000,image:'pets/lava_hellcat.png',petType:'cat',rarity:'地獄神話',hungerMultiplier:1.6,bonuses:{casino:0.06,work:0.07},bonusText:'賭場獲勝派彩最高 +6%｜工作收入最高 +7%',description:'從熔岩貴賓廳誕生的黑曜獄貓，金色雙眼能看穿籌碼與商機。每日心情消耗為一般貓的 1.6 倍，同行時可同時強化派彩與工作收入。'},
  underworld_phoenix:{name:'冥焰不死鳥｜幽藍',emoji:'🦅',price:8880000,image:'pets/underworld_phoenix.png',petType:'bird',rarity:'地獄神話',hungerMultiplier:1.8,bonuses:{stamina:20,discount:0.07},bonusText:'每日體力上限最高 +20｜體力商城折扣最高 7%',description:'棲息在地獄輪盤祭壇上的冥焰不死鳥，幽藍火羽能替主人恢復精神並尋找珍稀補給。每日心情消耗為一般鳥類的 1.8 倍。'}
};
const petItemCatalog={
  canned_food:{name:'鮮肉罐頭',emoji:'🥫',price:250,mood:25,description:'恢復陪伴寵物 25 點心情。'},
  bird_feed:{name:'鳥飼料',emoji:'🌾',price:300,mood:25,description:'營養均衡的鳥類飼料，恢復陪伴寵物 25 點心情。'},
  bird_food_bundle:{name:'鳥類食物禮包',emoji:'🛍️',price:700,mood:40,birdOnly:true,description:'鳥類專用的綜合飼料禮包，恢復同行鳥類 40 點心情。'},
  bug_bundle:{name:'蟲蟲禮包',emoji:'🐛',price:1000,mood:55,birdOnly:true,description:'富含蛋白質的鳥類蟲蟲大餐，恢復同行鳥類 55 點心情。'},
  nut_bundle:{name:'堅果禮包',emoji:'🥜',price:1400,mood:70,birdOnly:true,description:'精選堅果組成的豪華鳥類禮包，恢復同行鳥類 70 點心情。'},
  canned_bundle:{name:'犬貓罐頭禮包',emoji:'🥫',price:800,mood:45,allowedPetTypes:['dog','cat'],targetLabel:'犬貓專用',description:'犬貓專用的綜合鮮肉罐頭禮包，恢復同行犬貓 45 點心情。'},
  freeze_dried_bundle:{name:'凍乾禮包',emoji:'🍖',price:1300,mood:65,allowedPetTypes:['dog','cat'],targetLabel:'犬貓專用',description:'使用優質肉類製作的犬貓凍乾禮包，恢復同行犬貓 65 點心情。'},
  myna_premium_nest:{name:'八哥尊榮巢居',emoji:'🪹',price:28888,image:'pets/myna_premium_nest.jpg',permanent:true,birdOnly:true,moodDecayReduction:5,description:'以黑金高級材質打造的永久鳥類巢居。擁有後自動生效，所有鳥類寵物每日心情消耗減少 5 點，每位玩家限購一座。'},
  squeaky_ball:{name:'響聲球',emoji:'🎾',price:450,mood:20,description:'陪寵物玩耍，恢復 20 點心情。'},
  grooming_kit:{name:'洗護組',emoji:'🧴',price:650,mood:30,description:'替寵物整理毛髮，恢復 30 點心情。'},
  luxury_bed:{name:'豪華睡床券',emoji:'🛏️',price:1200,mood:50,description:'讓寵物好好休息，恢復 50 點心情。'}
};
const dealerImages={
  verify:assetPath('dealer_verify.webp'),
  shoes:assetPath('dealer_shoes.webp'),
  judge:assetPath('dealer_judge.jpg')
};
const hospitalCheckGif=assetPath('mizi_check.gif');
const duelModeImage=assetPath('duel_mode.png');
const luckyWheelSpinGifs={
  blank:assetPath('lucky_wheel/lucky_wheel_blank.gif'),
  car:assetPath('lucky_wheel/lucky_wheel_car.gif'),
  gold:assetPath('lucky_wheel/lucky_wheel_gold.gif'),
  diamond:assetPath('lucky_wheel/lucky_wheel_diamond.gif')
};
const jailRescueImages={
  force:{path:assetPath('jail/rescue_force.jpg'),name:'jail_rescue_force.jpg'},
  seduce:{path:assetPath('jail/rescue_seduce.jpg'),name:'jail_rescue_seduce.jpg'}
};
const jailRescueImageUrl=method=>`attachment://${jailRescueImages[method].name}`;
function jailRescuePayload(embed,method) {
  const image=jailRescueImages[method];
  embed.setImage(jailRescueImageUrl(method));
  return {embeds:[embed],files:[new AttachmentBuilder(image.path,{name:image.name})]};
}
const heistSceneImages={
  planning:{path:assetPath('heist/planning_room.jpg'),name:'heist_planning.jpg'},
  planning_v2:{path:assetPath('heist/planning_room_v2.jpg'),name:'heist_planning_v2.jpg'},
  approach:{path:assetPath('heist/bank_approach.jpg'),name:'heist_approach.jpg'},
  approach_v2:{path:assetPath('heist/bank_approach_v2.jpg'),name:'heist_approach_v2.jpg'},
  assault:{path:assetPath('heist/bank_assault.jpg'),name:'heist_assault.jpg'},
  assault_v2:{path:assetPath('heist/bank_assault_v2.jpg'),name:'heist_assault_v2.jpg'},
  sewer:{path:assetPath('heist/sewer_escape.jpg'),name:'heist_sewer.jpg'},
  sewer_v2:{path:assetPath('heist/sewer_escape_v2.jpg'),name:'heist_sewer_v2.jpg'},
  helicopter:{path:assetPath('heist/helicopter_escape.jpg'),name:'heist_helicopter.jpg'},
  helicopter_v2:{path:assetPath('heist/helicopter_escape_v2.jpg'),name:'heist_helicopter_v2.jpg'},
  success:{path:assetPath('heist/escape_success.jpg'),name:'heist_escape_success.jpg'},
  arrested:{path:assetPath('heist/arrested.jpg'),name:'heist_arrested.jpg'},
  arrested_v2:{path:assetPath('heist/arrested_v2.jpg'),name:'heist_arrested_v2.jpg'},
  chase:{path:assetPath('heist/police_chase_latest.jpg'),name:'heist_police_chase.jpg'},
  chase_v2:{path:assetPath('heist/police_chase_v2.jpg'),name:'heist_police_chase_v2.jpg'},
  surrounded:{path:assetPath('heist/police_surrounded_latest.jpg'),name:'heist_surrounded.jpg'},
  surrounded_v2:{path:assetPath('heist/police_surrounded_v2.jpg'),name:'heist_surrounded_v2.jpg'},
  sewer_failure:{path:assetPath('heist/sewer_failure.jpg'),name:'heist_sewer_failure.jpg'},
  helicopter_failure:{path:assetPath('heist/helicopter_failure.jpg'),name:'heist_helicopter_failure.jpg'},
  vault_diamonds:{path:assetPath('heist/vault_diamonds.jpg'),name:'heist_vault_diamonds.jpg'},
  vault_cash:{path:assetPath('heist/vault_cash.jpg'),name:'heist_vault_cash.jpg'},
  vault_gold:{path:assetPath('heist/vault_gold.jpg'),name:'heist_vault_gold.jpg'},
  vault_hao_xinyi_deed:{path:assetPath('heist/vault_hao_xinyi_deed.png'),name:'heist_vault_hao_xinyi_deed.png'},
  police_dog_1:{path:assetPath('heist/police_dog_1.jpg'),name:'heist_police_dog_1.jpg'},
  police_dog_2:{path:assetPath('heist/police_dog_2.jpg'),name:'heist_police_dog_2.jpg'},
  deception_uniform:{path:assetPath('heist/deception_uniform.jpg'),name:'heist_deception_uniform.jpg'},
  museum_1:{path:assetPath('heist/museum_1.jpg'),name:'heist_museum_1.jpg'},
  museum_2:{path:assetPath('heist/museum_2.jpg'),name:'heist_museum_2.jpg'},
  museum_3:{path:assetPath('heist/museum_3.jpg'),name:'heist_museum_3.jpg'},
  museum_4:{path:assetPath('heist/museum_4.jpg'),name:'heist_museum_4.jpg'},
  museum_5:{path:assetPath('heist/museum_5.jpg'),name:'heist_museum_5.jpg'},
  museum_6:{path:assetPath('heist/museum_6.jpg'),name:'heist_museum_6.jpg'},
  museum_7:{path:assetPath('heist/museum_7.jpg'),name:'heist_museum_7.jpg'},
  museum_clever:{path:assetPath('heist/museum_clever.jpg'),name:'heist_museum_clever.jpg'},
  museum_loot_art:{path:assetPath('heist/museum_loot_art.jpg'),name:'heist_museum_loot_art.jpg'},
  museum_loot_antiques:{path:assetPath('heist/museum_loot_antiques.jpg'),name:'heist_museum_loot_antiques.jpg'},
  museum_loot_gold:{path:assetPath('heist/museum_loot_gold.jpg'),name:'heist_museum_loot_gold.jpg'}
};
const heistSceneUrl=scene=>`attachment://${heistSceneImages[scene].name}`;
const heistSceneVariants={
  planning:['planning','planning_v2'],
  approach:['approach','approach_v2'],
  assault:['assault','assault_v2'],
  sewer:['sewer','sewer_v2'],
  helicopter:['helicopter','helicopter_v2'],
  chase:['chase','chase_v2'],
  arrested:['arrested','arrested_v2'],
  surrounded:['surrounded','surrounded_v2']
};
const randomHeistScene=scene=>{
  const variants=heistSceneVariants[scene]||[scene];
  return variants[Math.floor(Math.random()*variants.length)];
};
const heistFailureScene=plan=>plan==='sewer'?'sewer_failure':plan==='helicopter'?'helicopter_failure':'surrounded';
const randomPoliceDogScene=()=>Math.random()<0.5?'police_dog_1':'police_dog_2';
const museumSceneIds=['museum_1','museum_2','museum_3','museum_4','museum_5','museum_6','museum_7'];
const randomMuseumScene=()=>museumSceneIds[Math.floor(Math.random()*museumSceneIds.length)];
function heistScenePayload(embed,scene) {
  const selectedScene=randomHeistScene(scene),image=heistSceneImages[selectedScene];
  if(!image) return {embeds:[embed],attachments:[],files:[]};
  embed.setImage(heistSceneUrl(selectedScene));
  return {
    embeds:[embed],
    attachments:[],
    files:[new AttachmentBuilder(image.path,{name:image.name})]
  };
}
async function publishLatestHeistResult(interaction,payload) {
  const {attachments,...followUpPayload}=payload;
  const invalidWebhookCodes=new Set([50027,10015,10062]);
  const isInvalidWebhook=error=>invalidWebhookCodes.has(Number(error?.code||error?.rawError?.code||0));
  const sendChannelFallback=async error=>{
    const channel=interaction.channel
      ||(interaction.channelId?await client.channels.fetch(interaction.channelId).catch(()=>null):null);
    if(!channel?.isTextBased()||typeof channel.send!=='function') throw error;
    console.warn(`搶劫最終結果改用頻道備援 user=${interaction.user?.id||'unknown'} code=${error?.code||error?.rawError?.code||'unknown'}`);
    const userId=interaction.user?.id;
    return channel.send({
      ...followUpPayload,
      content:userId?`<@${userId}> 搶劫已完成，以下為本次最終結果。`:undefined,
      allowedMentions:userId?{users:[userId],roles:[],repliedUser:false}:{parse:[]}
    });
  };
  try {
    await interaction.editReply({
      embeds:[new EmbedBuilder().setColor(0x607D8B).setTitle('🏁 搶劫任務已完成').setDescription('完整的最新結果已發布在頻道最下方，玩家不需要再往上翻找。')],
      components:[],attachments:[],files:[]
    });
    try {
      return await interaction.followUp({...followUpPayload,allowedMentions:{parse:[]}});
    } catch(error) {
      if(!isInvalidWebhook(error)) throw error;
      return sendChannelFallback(error);
    }
  } catch(error) {
    if(!isInvalidWebhook(error)) throw error;
    return sendChannelFallback(error);
  }
}
function dealerReaction(playerWon) {
  if(playerWon) return {quote:'💢 莊家：「我要驗牌！」',path:dealerImages.verify,name:'dealer_verify.webp'};
  const reactions=[
    {quote:'😏 莊家：「給我擦皮鞋。」',path:dealerImages.shoes,name:'dealer_shoes.webp'},
    {quote:'😎 莊家：「裁判和球員都是我的，你拿什麼跟我鬥？」',path:dealerImages.judge,name:'dealer_judge.jpg'}
  ];
  return reactions[Math.floor(Math.random()*reactions.length)];
}
function highStakeRakeRate(bet) {
  if(!Number.isSafeInteger(bet)||bet<1) return 0;
  return HIGH_STAKE_RAKE_TIERS.find(tier=>bet>=tier.minimum)?.rate||0;
}
function highStakeRakeAmount(bet,grossProfit) {
  const rate=highStakeRakeRate(bet);
  return {rate,amount:rate>0?Math.max(0,Math.floor(grossProfit*rate)):0};
}
function collectHighStakeRake(g,u,bet,grossProfit,game,{unlocked=false}={}) {
  const rake=highStakeRakeAmount(bet,grossProfit);
  if(rake.amount>0) {
    const changeVault=unlocked?changeCasinoVaultUnlocked:changeCasinoVault;
    changeVault(g,rake.amount,'high_stake_rake',u,`${game}｜高額賭局獲利抽成 ${Math.round(rake.rate*100)}%`);
  }
  return rake;
}
function creditPvpPrize(g,u,bet,grossPayout,kind,actor,reason,{unlocked=false}={}) {
  if(!unlocked) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result=creditPvpPrize(g,u,bet,grossPayout,kind,actor,reason,{unlocked:true});
      db.exec('COMMIT');
      return result;
    } catch(error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const grossProfit=Math.max(0,grossPayout-bet),rake=highStakeRakeAmount(bet,grossProfit);
  const netPayout=Math.max(0,grossPayout-rake.amount);
  const before=balance(g,u),after=changeBalanceUnlocked(g,u,netPayout,kind,actor,reason);
  if(rake.amount>0) collectHighStakeRake(g,u,bet,grossProfit,reason,{unlocked:true});
  return {credited:after-before,grossPayout,netPayout,rake:rake.amount,rakeRate:rake.rate};
}
function settleGamePayout(g,u,bet,payout,game,{balanceChanger=changeBalance,allIn=false}={}) {
  const allInProgress=allIn?recordCasinoAllIn(g,u,game,bet):null;
  let titleMultiplier=1,titleInitialMultiplier=1,titleActive=false,titleSkillTriggered=false,titleId='';
  if(payout>bet) {
    recordCasinoGameWin(g,u,game);
    if(allIn&&equippedTitleId(g,u)==='all_in_hero'&&claimAllInHeroDaily(g,u)) {
      titleId='all_in_hero';
      titleActive=true;
      titleInitialMultiplier=ALL_IN_HERO_PAYOUT_MULTIPLIER;
      titleMultiplier=ALL_IN_HERO_PAYOUT_MULTIPLIER;
    } else {
      titleId=luckyReturnsTitleId(g,u);
      titleActive=Boolean(titleId);
      titleInitialMultiplier=returnsCasinoMultiplier(g,u);
      titleMultiplier=titleInitialMultiplier;
      if(titleActive&&Math.random()<0.03) {
        titleSkillTriggered=true;
        titleMultiplier=returnsCasinoMultiplier(g,u);
      }
    }
    const regularMultiplier=game==='麻將'?1:weeklyCasinoMultiplier()*assetCasinoBonus(g,u)*(1+petBonus(g,u,'casino'));
    payout=Math.floor(payout*regularMultiplier*titleMultiplier);
  }
  if(!payout) return {credited:0,dog:false,rake:0,rakeRate:0,titleMultiplier,titleInitialMultiplier,titleActive,titleSkillTriggered,titleId,allInProgress};
  const dog=payout>bet && Math.random()<0.10;
  const amount=dog?bet:payout;
  // The wager was removed before the game started. Record the returned stake
  // separately from profit so economy reports do not count it as newly minted
  // income.
  const principal=Math.min(Math.max(0,bet),amount);
  const grossProfit=Math.max(0,amount-principal);
  const rake=highStakeRakeAmount(bet,grossProfit);
  const profit=Math.max(0,grossProfit-rake.amount);
  let credited=0;
  if(principal>0) {
    const before=balance(g,u);
    credited+=balanceChanger(g,u,principal,'wager_return',u,`${game}：返還下注本金`)-before;
  }
  if(profit>0) {
    const before=balance(g,u);
    credited+=balanceChanger(g,u,profit,'payout',u,dog?`${game}：博美犬叼走本局獲利`:game)-before;
  }
  if(rake.amount>0) collectHighStakeRake(g,u,bet,grossProfit,game,{unlocked:balanceChanger===changeBalanceUnlocked});
  return {credited,dog,stolen:dog?payout-bet:0,principal,grossProfit,rake:rake.amount,rakeRate:rake.rate,profitCredited:Math.max(0,credited-principal),titleMultiplier,titleInitialMultiplier,titleActive,titleSkillTriggered,titleId,allInProgress};
}
const dogChases=new Map();
const scratchTickets=new Map();
const duelChallenges=new Map();
const activeDuels=new Map();
const teamInvites=new Map();
const activeHeists=new Map();
const burglaryLobbies=new Map();
const dragonGateGames=new Map();
const mahjongRooms=new Map();
const assetTradeOffers=new Map();
const batchAssetRemovalOffers=new Map();
const batchAssetSlots=[1,2,3,4,5];
const assetPurchaseOffers=new Map();
const vehicleRecycleOffers=new Map();
const assetShopSessions=new Map();
const raceSessions=new Map();
const pvpRaceSessions=new Map();
const liarDiceSessions=new Map();
const jengaGames=new Map();
const targetShootingSessions=new Map();
const vehicleModSessions=new Map();
const activeHideoutRaids=new Map();
const TRANSPORT_PANEL_IDLE_MS=3*60*1000;
const transportPanelDeletionTimers=new Map();
const transportPanelCustomIdPrefixes=[
  'transport_hub_','transport_business:','transport_register:','transport_register_modal:',
  'transport_station:','transport_route:','transport_start:','transport_claim:','transport_refresh:',
  'transport_strike_pay:',
  'train_blind_box_','train_garage_upgrade:','coach_blind_box_','airline_register:','airline_register_modal:',
  'airline_airport:','airline_aircraft:','airline_route:','airline_start:','airline_buy_slot:',
  'airline_claim_select:','airline_claim:','airline_refresh:','enterprise_upgrade:'
];
function scheduleTransportPanelDeletion(message) {
  if(!message?.id||typeof message.delete!=='function') return false;
  const previous=transportPanelDeletionTimers.get(message.id);
  if(previous) clearTimeout(previous);
  const timer=setTimeout(async()=>{
    if(transportPanelDeletionTimers.get(message.id)!==timer) return;
    transportPanelDeletionTimers.delete(message.id);
    try { await message.delete(); }
    catch(error) { if(error?.code!==10008) console.error(`交通事業閒置訊息刪除失敗 message=${message.id}: ${error.message}`); }
  },TRANSPORT_PANEL_IDLE_MS);
  timer.unref?.();
  transportPanelDeletionTimers.set(message.id,timer);
  return true;
}
function touchTransportPanelInteraction(i) {
  if(!(i.isButton?.()||i.isStringSelectMenu?.()||i.isModalSubmit?.())) return false;
  if(!transportPanelCustomIdPrefixes.some(prefix=>i.customId?.startsWith(prefix))) return false;
  const ownerId=i.customId.split(':')[1];
  if(!ownerId||i.user?.id!==ownerId) return false;
  return scheduleTransportPanelDeletion(i.message);
}
async function replyTransportPanel(i,payload) {
  await i.reply(payload);
  const message=await i.fetchReply();
  scheduleTransportPanelDeletion(message);
  return message;
}
function dogChaseRow(userId,stolen) {
  const token=Math.random().toString(36).slice(2,10);
  dogChases.set(token,{userId,stolen,used:false});
  setTimeout(()=>dogChases.delete(token),10*60*1000);
  return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`dog_chase:${token}`).setLabel('追上博美犬拿回金幣').setEmoji('🐕').setStyle(ButtonStyle.Danger));
}
function scratchRow(token,ticket,finished=false) {
  return new ActionRowBuilder().addComponents([0,1,2].map(index=>new ButtonBuilder()
    .setCustomId(`scratch:${token}:${index}`)
    .setLabel(ticket.revealed.has(index)?ticket.icons[index]:'❔')
    .setStyle(finished?(ticket.payout?ButtonStyle.Success:ButtonStyle.Secondary):(ticket.revealed.has(index)?ButtonStyle.Primary:ButtonStyle.Secondary))
    .setDisabled(finished||ticket.revealed.has(index))));
}
function duelTurnRow(token,disabled=false) {
  return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`duel_fire:${token}`).setLabel(disabled?'決鬥結束':'扣下扳機').setEmoji('🎯').setStyle(disabled?ButtonStyle.Secondary:ButtonStyle.Danger).setDisabled(disabled));
}
function heistPrepRow(token,disabled=false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`heist_status:${token}`).setLabel('查看準備狀態').setEmoji('📋').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`heist_prep:${token}`).setLabel(disabled?'全隊準備完成':'完成事前準備').setEmoji('🧰').setStyle(disabled?ButtonStyle.Secondary:ButtonStyle.Primary).setDisabled(disabled)
  );
}
if (!TOKEN || !CLIENT_ID) throw new Error('請在 .env 設定 DISCORD_TOKEN 與 CLIENT_ID');

mkdirSync('data', { recursive: true });
const db = new DatabaseSync('data/casino.sqlite');
const stockMarket=createStockMarket(db,changeBalanceUnlocked);
db.exec(`
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS wallets (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, balance INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
    delta INTEGER NOT NULL, balance_after INTEGER NOT NULL, kind TEXT NOT NULL,
    actor_id TEXT, reason TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS jail (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, release_at INTEGER NOT NULL,
    reason TEXT NOT NULL, PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS bank_accounts (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, debt INTEGER NOT NULL DEFAULT 0,
    interest_day TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS player_stats (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, stamina INTEGER NOT NULL DEFAULT 800,
    stamina_day TEXT NOT NULL, PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS inventory (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, item_id TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id, item_id)
  );
  CREATE TABLE IF NOT EXISTS daily_income (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, income_day TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS event_effects (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, shop_sale_until INTEGER NOT NULL DEFAULT 0,
    half_stamina_until INTEGER NOT NULL DEFAULT 0, double_work_until INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS hospital_lock (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, release_at INTEGER NOT NULL,
    reason TEXT NOT NULL, PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS daily_work (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, work_day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS jail_training (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS jail_escape (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS stamina_bonus (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, bonus_day TEXT NOT NULL, bonus INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS daily_stamina_restore (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, claim_day TEXT NOT NULL,
    claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS casino_career_profiles (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
    total_reputation INTEGER NOT NULL DEFAULT 0,
    contracts_completed INTEGER NOT NULL DEFAULT 0,
    successful_contracts INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS casino_district_reputation (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, district_id TEXT NOT NULL,
    reputation INTEGER NOT NULL DEFAULT 0,
    contracts_completed INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id,district_id)
  );
  CREATE TABLE IF NOT EXISTS casino_career_contracts (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, slot TEXT NOT NULL,
    cycle_key TEXT NOT NULL, contract_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed')),
    outcome TEXT CHECK (outcome IN ('success','failed')),
    selected_asset_id TEXT,
    reward INTEGER NOT NULL DEFAULT 0,
    reputation_awarded INTEGER NOT NULL DEFAULT 0,
    accepted_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id,slot,cycle_key)
  );
  CREATE INDEX IF NOT EXISTS idx_casino_career_contracts_current
    ON casino_career_contracts(guild_id,user_id,cycle_key,status);
  CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, leader_id TEXT NOT NULL,
    name TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS team_members (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, team_id INTEGER NOT NULL,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS announcement_channels (
    guild_id TEXT PRIMARY KEY, channel_id TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS heist_announcement_channels (
    guild_id TEXT PRIMARY KEY, channel_id TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS scheduled_announcements (
    guild_id TEXT NOT NULL, kind TEXT NOT NULL, slot TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, kind, slot)
  );
  CREATE TABLE IF NOT EXISTS casino_daily_player_activity (
    guild_id TEXT PRIMARY KEY, day_key TEXT NOT NULL,
    last_activity_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS casino_housekeeping_runs (
    guild_id TEXT NOT NULL, day_key TEXT NOT NULL, task_id TEXT NOT NULL,
    sent_at INTEGER NOT NULL,
    PRIMARY KEY (guild_id, day_key)
  );
  CREATE TABLE IF NOT EXISTS solo_heist_settings (
    guild_id TEXT PRIMARY KEY, base_chance INTEGER NOT NULL DEFAULT 35
  );
  CREATE TABLE IF NOT EXISTS heist_campaign_days (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, day_key TEXT NOT NULL, week_key TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('solo','team')), outcome TEXT NOT NULL CHECK (outcome IN ('success','failed')),
    completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id,day_key)
  );
  CREATE TABLE IF NOT EXISTS heist_campaign_weeks (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, week_key TEXT NOT NULL,
    active_days INTEGER NOT NULL DEFAULT 0, successful_days INTEGER NOT NULL DEFAULT 0, milestone_mask INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id,week_key)
  );
  CREATE TABLE IF NOT EXISTS heist_heat (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, heat INTEGER NOT NULL DEFAULT 0,
    heat_day TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS player_profiles (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS player_cosmetics (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, cosmetic_id TEXT NOT NULL,
    purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, cosmetic_id)
  );
  CREATE TABLE IF NOT EXISTS player_appearance (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, slot TEXT NOT NULL, cosmetic_id TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, slot)
  );
  CREATE TABLE IF NOT EXISTS appearance_presets (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, preset_no INTEGER NOT NULL,
    name TEXT NOT NULL DEFAULT '', appearance_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, preset_no),
    CHECK (preset_no BETWEEN 1 AND 3)
  );
  CREATE TABLE IF NOT EXISTS system_migrations (
    migration_id TEXT PRIMARY KEY,
    details_json TEXT NOT NULL DEFAULT '{}',
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS player_tutorials (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, tutorial_id TEXT NOT NULL,
    seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, tutorial_id)
  );
  CREATE TABLE IF NOT EXISTS player_achievements (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, achievement_id TEXT NOT NULL,
    unlocked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, achievement_id)
  );
  CREATE TABLE IF NOT EXISTS achievement_progress (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, metric TEXT NOT NULL,
    value INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, metric)
  );
  CREATE TABLE IF NOT EXISTS casino_game_wins (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, game_id TEXT NOT NULL,
    wins INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, game_id)
  );
  CREATE TABLE IF NOT EXISTS casino_all_in_stats (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    all_in_count INTEGER NOT NULL DEFAULT 0,
    unlocked_at TEXT,
    dm_notified_at INTEGER,
    hero_trigger_day TEXT,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS casino_all_in_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    game TEXT NOT NULL,
    bet INTEGER NOT NULL,
    all_in_count INTEGER NOT NULL,
    channel_id TEXT,
    message_id TEXT,
    broadcasted_at INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_casino_all_in_events_pending
    ON casino_all_in_events(broadcasted_at,id);
  CREATE TABLE IF NOT EXISTS player_assets (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, asset_id TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 0,
    acquired_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, asset_id)
  );
  CREATE TABLE IF NOT EXISTS player_hideouts (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, property_id TEXT NOT NULL,
    vault_level INTEGER NOT NULL DEFAULT 0,
    armory_level INTEGER NOT NULL DEFAULT 0,
    garage_level INTEGER NOT NULL DEFAULT 0,
    security_level INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS asset_rentals (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, asset_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
    buff_id TEXT,
    rented_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, asset_id)
  );
  CREATE TABLE IF NOT EXISTS property_businesses (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    property_id TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 1,
    condition INTEGER NOT NULL DEFAULT 100,
    maintenance_day TEXT,
    insurance_day TEXT,
    license_week TEXT,
    total_collected INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, property_id)
  );
  CREATE TABLE IF NOT EXISTS property_operations (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    property_id TEXT NOT NULL,
    gross_revenue INTEGER NOT NULL,
    operating_cost INTEGER NOT NULL,
    event_id TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    completes_at INTEGER NOT NULL,
    PRIMARY KEY (guild_id, user_id, property_id)
  );
  CREATE INDEX IF NOT EXISTS idx_property_operations_completion
    ON property_operations(completes_at);
  CREATE TABLE IF NOT EXISTS web_real_estate_plots (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    plot_no INTEGER NOT NULL,
    building_id TEXT,
    level INTEGER NOT NULL DEFAULT 1,
    condition INTEGER NOT NULL DEFAULT 100,
    construction_started_at INTEGER,
    construction_completes_at INTEGER,
    operation_started_at INTEGER,
    operation_completes_at INTEGER,
    operation_revenue INTEGER,
    operation_cost INTEGER,
    operation_event_id TEXT,
    maintenance_day TEXT,
    insurance_day TEXT,
    license_week TEXT,
    total_collected INTEGER NOT NULL DEFAULT 0,
    unlocked_at INTEGER NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id,plot_no)
  );
  CREATE INDEX IF NOT EXISTS idx_web_real_estate_operations
    ON web_real_estate_plots(operation_completes_at);
  CREATE TABLE IF NOT EXISTS web_city_states (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    tiles_json TEXT NOT NULL,
    unclaimed_tax INTEGER NOT NULL DEFAULT 0,
    total_tax INTEGER NOT NULL DEFAULT 0,
    last_tick_at INTEGER NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS asset_bonuses (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, asset_id TEXT NOT NULL, buff_id TEXT NOT NULL,
    assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, asset_id)
  );
  CREATE TABLE IF NOT EXISTS vehicle_mods (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, asset_id TEXT NOT NULL,
    paint_id TEXT NOT NULL DEFAULT 'factory', wheels_id TEXT NOT NULL DEFAULT 'stock',
    spoiler_id TEXT NOT NULL DEFAULT 'stock', widebody_id TEXT NOT NULL DEFAULT 'stock',
    engine_id TEXT NOT NULL DEFAULT 'stock', suspension_id TEXT NOT NULL DEFAULT 'stock',
    total_spent INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, asset_id)
  );
  CREATE TABLE IF NOT EXISTS asset_market_listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, seller_id TEXT NOT NULL,
    asset_id TEXT NOT NULL, quantity INTEGER NOT NULL, price INTEGER NOT NULL, buff_id TEXT,
    status TEXT NOT NULL DEFAULT 'active', buyer_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, completed_at TEXT
  );
  CREATE TABLE IF NOT EXISTS black_market_auctions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL, seller_id TEXT NOT NULL,
    asset_id TEXT NOT NULL, quantity INTEGER NOT NULL, buff_id TEXT,
    minimum_bid INTEGER NOT NULL, reserve_price INTEGER NOT NULL,
    bid_count INTEGER NOT NULL DEFAULT 0,
    starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','expired','cancelled')),
    winner_id TEXT, final_price INTEGER, settled_at INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_black_market_auctions_active
    ON black_market_auctions(guild_id,status,ends_at);
  CREATE TABLE IF NOT EXISTS black_market_bids (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    auction_id INTEGER NOT NULL, guild_id TEXT NOT NULL, bidder_id TEXT NOT NULL,
    amount INTEGER NOT NULL, refunded_at INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (auction_id,bidder_id)
  );
  CREATE INDEX IF NOT EXISTS idx_black_market_bids_auction
    ON black_market_bids(auction_id,amount DESC,created_at);
  CREATE TABLE IF NOT EXISTS wanted_profiles (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
    wanted_score INTEGER NOT NULL DEFAULT 0, bounty_amount INTEGER NOT NULL DEFAULT 0,
    last_heist_at INTEGER, last_captured_at INTEGER,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS bounty_hunts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL, hunter_id TEXT NOT NULL, target_id TEXT NOT NULL,
    weapon_id TEXT NOT NULL, success_chance INTEGER NOT NULL, bounty_paid INTEGER NOT NULL DEFAULT 0,
    outcome TEXT NOT NULL CHECK (outcome IN ('captured','escaped')),
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bounty_hunts_hunter
    ON bounty_hunts(guild_id,hunter_id,created_at DESC);
  CREATE TABLE IF NOT EXISTS asset_auctions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    asset_id TEXT NOT NULL,
    start_price INTEGER NOT NULL,
    current_bid INTEGER NOT NULL DEFAULT 0,
    current_bidder_id TEXT,
    current_bidder_guild_id TEXT,
    bid_count INTEGER NOT NULL DEFAULT 0,
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','expired')),
    winner_id TEXT,
    final_price INTEGER,
    announced_at INTEGER,
    last_reminder_at INTEGER,
    announcement_channel_id TEXT,
    announcement_message_id TEXT,
    closed_announced_at INTEGER,
    settled_at INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_asset_auctions_active_guild
    ON asset_auctions(guild_id) WHERE status='active';
  CREATE INDEX IF NOT EXISTS idx_asset_auctions_settlement
    ON asset_auctions(status,ends_at);
  CREATE TABLE IF NOT EXISTS asset_auction_bids (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    auction_id INTEGER NOT NULL,
    guild_id TEXT NOT NULL,
    bidder_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_asset_auction_bids_auction
    ON asset_auction_bids(auction_id,id);
  CREATE TABLE IF NOT EXISTS lucky_wheel_daily (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, spin_day TEXT NOT NULL,
    spins INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS target_shooting_records (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, last_played_at INTEGER NOT NULL,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS player_pets (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, pet_id TEXT NOT NULL,
    nickname TEXT, happiness INTEGER NOT NULL DEFAULT 70, mood_day TEXT NOT NULL,
    acquired_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id, pet_id)
  );
  CREATE TABLE IF NOT EXISTS pet_profiles (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, active_pet_id TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS pet_inventory (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, item_id TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id, item_id)
  );
  CREATE TABLE IF NOT EXISTS casino_vault (
    guild_id TEXT PRIMARY KEY,
    balance INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS casino_vault_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    delta INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    kind TEXT NOT NULL,
    user_id TEXT,
    reason TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS world_bosses (
    guild_id TEXT PRIMARY KEY,
    boss_id TEXT NOT NULL,
    name TEXT NOT NULL,
    max_hp INTEGER NOT NULL,
    current_hp INTEGER NOT NULL,
    reward_pool INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active','defeated','escaped')),
    started_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    defeated_at INTEGER,
    last_killer_id TEXT
  );
  CREATE TABLE IF NOT EXISTS world_boss_contributions (
    guild_id TEXT NOT NULL,
    boss_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    damage INTEGER NOT NULL DEFAULT 0,
    attack_count INTEGER NOT NULL DEFAULT 0,
    last_attack_at INTEGER NOT NULL DEFAULT 0,
    reward INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id,boss_id,user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_world_boss_contributions_rank
    ON world_boss_contributions(guild_id,boss_id,damage DESC);
  CREATE TABLE IF NOT EXISTS player_transfers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    recipient_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    fee INTEGER NOT NULL,
    recipient_received INTEGER NOT NULL DEFAULT 0,
    sender_recovered INTEGER NOT NULL DEFAULT 0,
    extra_from_vault INTEGER NOT NULL DEFAULT 0,
    event TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_player_transfers_sender ON player_transfers(guild_id,sender_id,created_at);
  CREATE INDEX IF NOT EXISTS idx_player_transfers_status ON player_transfers(guild_id,status);
  CREATE TABLE IF NOT EXISTS web_vehicle_pvp_races (
    race_id TEXT PRIMARY KEY,
    room_code TEXT NOT NULL UNIQUE,
    guild_id TEXT NOT NULL,
    challenger_id TEXT NOT NULL,
    challenger_name TEXT NOT NULL,
    challenger_asset_id TEXT NOT NULL,
    opponent_id TEXT,
    opponent_name TEXT,
    opponent_asset_id TEXT,
    bet INTEGER NOT NULL,
    scene_id TEXT,
    status TEXT NOT NULL DEFAULT 'waiting',
    events_json TEXT,
    winner_id TEXT,
    is_draw INTEGER NOT NULL DEFAULT 0,
    result_json TEXT,
    started_at INTEGER,
    finishes_at INTEGER,
    expires_at INTEGER NOT NULL,
    settled_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS character_styles (
    style_id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL,
    character_id TEXT NOT NULL,
    name TEXT NOT NULL,
    image_file TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_character_styles_character ON character_styles(guild_id,character_id,active,created_at);
  CREATE TABLE IF NOT EXISTS player_character_styles (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    character_id TEXT NOT NULL,
    style_id TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_web_vehicle_pvp_status ON web_vehicle_pvp_races(guild_id,status,expires_at);
  CREATE INDEX IF NOT EXISTS idx_web_vehicle_pvp_challenger ON web_vehicle_pvp_races(guild_id,challenger_id,created_at);
  CREATE INDEX IF NOT EXISTS idx_web_vehicle_pvp_opponent ON web_vehicle_pvp_races(guild_id,opponent_id,created_at);
  CREATE TABLE IF NOT EXISTS web_mahjong_rooms (
    room_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'lobby',
    state_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS web_mahjong_players (
    room_id TEXT NOT NULL, player_id TEXT NOT NULL, name TEXT NOT NULL, seat INTEGER NOT NULL,
    joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (room_id, player_id)
  );
  CREATE TABLE IF NOT EXISTS web_scratch_tickets (
    ticket_id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, bet INTEGER NOT NULL,
    icons_json TEXT NOT NULL, payout INTEGER NOT NULL,
    all_in INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending', result_json TEXT,
    dog_stolen INTEGER NOT NULL DEFAULT 0,
    dog_chase_status TEXT NOT NULL DEFAULT 'none',
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    settled_at TEXT
  );
  CREATE TABLE IF NOT EXISTS web_jenga_games (
    game_id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, bet INTEGER NOT NULL,
    all_in INTEGER NOT NULL DEFAULT 0,
    pulls INTEGER NOT NULL DEFAULT 0,
    risk_bonus REAL NOT NULL DEFAULT 0,
    blocks_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    result_json TEXT,
    dog_stolen INTEGER NOT NULL DEFAULT 0,
    dog_chase_status TEXT NOT NULL DEFAULT 'none',
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at INTEGER NOT NULL,
    settled_at TEXT
  );
  CREATE TABLE IF NOT EXISTS web_claw_games (
    game_id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    cost INTEGER NOT NULL,
    prizes_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    claw_x REAL NOT NULL DEFAULT 50,
    selected_prize_id TEXT,
    won INTEGER NOT NULL DEFAULT 0,
    result_json TEXT,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    settled_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_web_claw_owner ON web_claw_games(guild_id,user_id,status,expires_at);
  CREATE TABLE IF NOT EXISTS airline_companies (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    company_name TEXT NOT NULL,
    airport_id TEXT,
    aircraft_id TEXT,
    route_id TEXT,
    flight_slots INTEGER NOT NULL DEFAULT 1,
    company_level INTEGER NOT NULL DEFAULT 1,
    upkeep_day TEXT,
    license_expires_at INTEGER,
    registered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS airline_flights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    flight_slot INTEGER NOT NULL,
    airport_id TEXT NOT NULL,
    aircraft_id TEXT NOT NULL,
    route_id TEXT NOT NULL,
    gross_revenue INTEGER NOT NULL,
    operating_cost INTEGER NOT NULL,
    event_id TEXT,
    started_at INTEGER NOT NULL,
    completes_at INTEGER NOT NULL,
    dm_notified_at INTEGER,
    channel_notified_at INTEGER,
    UNIQUE (guild_id,user_id,flight_slot)
  );
  CREATE INDEX IF NOT EXISTS idx_airline_flights_owner
    ON airline_flights(guild_id,user_id,completes_at);
  CREATE TABLE IF NOT EXISTS transport_companies (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    company_name TEXT NOT NULL,
    station_id TEXT,
    route_id TEXT,
    registered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS transport_operations (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    station_id TEXT NOT NULL,
    route_id TEXT NOT NULL,
    gross_revenue INTEGER NOT NULL,
    operating_cost INTEGER NOT NULL,
    started_at INTEGER NOT NULL,
    completes_at INTEGER NOT NULL,
    dm_notified_at INTEGER,
    channel_notified_at INTEGER,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_transport_operations_completion
    ON transport_operations(completes_at,dm_notified_at,channel_notified_at);
  CREATE TABLE IF NOT EXISTS transport_business_companies (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    business_type TEXT NOT NULL CHECK (business_type IN ('rail','coach','freight','shipping')),
    company_name TEXT NOT NULL,
    station_id TEXT,
    route_id TEXT,
    vehicle_id TEXT,
    company_level INTEGER NOT NULL DEFAULT 1,
    upkeep_day TEXT,
    license_expires_at INTEGER,
    registered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id,business_type)
  );
  CREATE TABLE IF NOT EXISTS transport_business_operations (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    business_type TEXT NOT NULL CHECK (business_type IN ('rail','coach','freight','shipping')),
    station_id TEXT NOT NULL,
    route_id TEXT NOT NULL,
    vehicle_id TEXT,
    train_id TEXT,
    truck_id TEXT,
    gross_revenue INTEGER NOT NULL,
    operating_cost INTEGER NOT NULL,
    event_id TEXT,
    started_at INTEGER NOT NULL,
    completes_at INTEGER NOT NULL,
    dm_notified_at INTEGER,
    channel_notified_at INTEGER,
    PRIMARY KEY (guild_id,user_id,business_type)
  );
  CREATE INDEX IF NOT EXISTS idx_transport_business_operations_completion
    ON transport_business_operations(completes_at,dm_notified_at,channel_notified_at);
  CREATE TABLE IF NOT EXISTS transport_daily_operations (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    business_type TEXT NOT NULL CHECK (business_type IN ('airline','rail','coach','freight','shipping')),
    operation_day TEXT NOT NULL,
    operation_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id,business_type,operation_day)
  );
  CREATE TABLE IF NOT EXISTS transport_incidents (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    business_type TEXT NOT NULL CHECK (business_type IN ('airline','rail','coach','freight','shipping')),
    route_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    resolution_fee INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY (guild_id,user_id,business_type)
  );
  CREATE TABLE IF NOT EXISTS train_garages (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 1 CHECK (capacity BETWEEN 1 AND 20),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS train_blind_box_daily (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    purchase_day TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS coach_blind_box_daily (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    purchase_day TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS shipping_blind_box_daily (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    purchase_day TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id,user_id)
  );
  WITH legacy_company AS (
    SELECT company.*,
      COALESCE(
        CASE company.station_id
          WHEN 'grand_bay_high_speed_rail_terminal' THEN 'rail'
          WHEN 'lotus_metropolitan_coach_terminal' THEN 'coach'
          WHEN 'harbor_crown_freight_terminal' THEN 'freight'
        END,
        CASE
          WHEN company.route_id LIKE 'rail_%' THEN 'rail'
          WHEN company.route_id LIKE 'coach_%' THEN 'coach'
          WHEN company.route_id LIKE 'freight_%' THEN 'freight'
        END,
        CASE
          WHEN EXISTS (SELECT 1 FROM player_assets asset WHERE asset.guild_id=company.guild_id AND asset.user_id=company.user_id AND asset.asset_id='grand_bay_high_speed_rail_terminal' AND asset.quantity>0) THEN 'rail'
          WHEN EXISTS (SELECT 1 FROM player_assets asset WHERE asset.guild_id=company.guild_id AND asset.user_id=company.user_id AND asset.asset_id='lotus_metropolitan_coach_terminal' AND asset.quantity>0) THEN 'coach'
          WHEN EXISTS (SELECT 1 FROM player_assets asset WHERE asset.guild_id=company.guild_id AND asset.user_id=company.user_id AND asset.asset_id='harbor_crown_freight_terminal' AND asset.quantity>0) THEN 'freight'
        END
      ) AS business_type
    FROM transport_companies company
  )
  INSERT OR IGNORE INTO transport_business_companies(guild_id,user_id,business_type,company_name,station_id,route_id,registered_at,updated_at)
  SELECT guild_id,user_id,business_type,company_name,
    CASE business_type
      WHEN 'rail' THEN 'grand_bay_high_speed_rail_terminal'
      WHEN 'coach' THEN 'lotus_metropolitan_coach_terminal'
      WHEN 'freight' THEN 'harbor_crown_freight_terminal'
    END,
    CASE
      WHEN business_type='rail' AND route_id LIKE 'rail_%' THEN route_id
      WHEN business_type='coach' AND route_id LIKE 'coach_%' THEN route_id
      WHEN business_type='freight' AND route_id LIKE 'freight_%' THEN route_id
      ELSE NULL
    END,
    registered_at,updated_at
  FROM legacy_company
  WHERE business_type IS NOT NULL;
  INSERT OR IGNORE INTO transport_business_operations(
    guild_id,user_id,business_type,station_id,route_id,gross_revenue,operating_cost,started_at,completes_at,dm_notified_at,channel_notified_at
  )
  SELECT guild_id,user_id,
    CASE
      WHEN station_id='grand_bay_high_speed_rail_terminal' OR route_id LIKE 'rail_%' THEN 'rail'
      WHEN station_id='lotus_metropolitan_coach_terminal' OR route_id LIKE 'coach_%' THEN 'coach'
      WHEN station_id='harbor_crown_freight_terminal' OR route_id LIKE 'freight_%' THEN 'freight'
    END,
    station_id,route_id,gross_revenue,operating_cost,started_at,completes_at,dm_notified_at,channel_notified_at
  FROM transport_operations
  WHERE station_id IN ('grand_bay_high_speed_rail_terminal','lotus_metropolitan_coach_terminal','harbor_crown_freight_terminal')
     OR route_id LIKE 'rail_%' OR route_id LIKE 'coach_%' OR route_id LIKE 'freight_%';
  DELETE FROM transport_operations
  WHERE station_id IN ('grand_bay_high_speed_rail_terminal','lotus_metropolitan_coach_terminal','harbor_crown_freight_terminal')
     OR route_id LIKE 'rail_%' OR route_id LIKE 'coach_%' OR route_id LIKE 'freight_%';
  DROP TRIGGER IF EXISTS ledger_collect_casino_vault;
  CREATE TRIGGER ledger_collect_casino_vault
  AFTER INSERT ON ledger
  WHEN NEW.delta < 0 AND NEW.kind NOT IN (
    'asset_trade','market_purchase','market_sale','theft','pvp_wager','wager_return',
    'admin_adjust','bank_deposit','bank_withdraw','loan_repayment','casino_vault_heist',
    'player_transfer','transfer_mizi_theft','enterprise_upgrade','auction_bid_escrow',
    'transport_maintenance','transport_insurance','transport_license'
  )
  BEGIN
    INSERT INTO casino_vault(guild_id,balance) VALUES(NEW.guild_id,ABS(NEW.delta))
      ON CONFLICT(guild_id) DO UPDATE SET balance=balance+ABS(NEW.delta),updated_at=CURRENT_TIMESTAMP;
    INSERT INTO casino_vault_ledger(guild_id,delta,balance_after,kind,user_id,reason)
      SELECT NEW.guild_id,ABS(NEW.delta),balance,'player_spending',NEW.user_id,NEW.reason
      FROM casino_vault WHERE guild_id=NEW.guild_id;
  END;
`);

const LEGACY_COSMETIC_PURGE_MIGRATION='2026-08-03-purge-legacy-cosmetic-purchases';
function purgeLegacyCosmeticDataOnce() {
  if(db.prepare('SELECT 1 FROM system_migrations WHERE migration_id=?').get(LEGACY_COSMETIC_PURGE_MIGRATION)) return null;
  const legacyCosmeticIds=cosmeticCatalog.filter(item=>item.slot!=='character').map(item=>item.id);
  db.exec('BEGIN IMMEDIATE');
  try {
    const placeholders=legacyCosmeticIds.map(()=>'?').join(','),purchases=legacyCosmeticIds.length
      ? db.prepare(`DELETE FROM player_cosmetics WHERE cosmetic_id IN (${placeholders})`).run(...legacyCosmeticIds)
      : {changes:0};
    const equipped=db.prepare("DELETE FROM player_appearance WHERE slot<>'character'").run();
    const presets=db.prepare('DELETE FROM appearance_presets').run();
    const details={purchases:Number(purchases.changes),equipped:Number(equipped.changes),presets:Number(presets.changes),charactersPreserved:true};
    db.prepare('INSERT INTO system_migrations(migration_id,details_json) VALUES(?,?)').run(LEGACY_COSMETIC_PURGE_MIGRATION,JSON.stringify(details));
    db.exec('COMMIT');
    console.log(`LEGACY_COSMETIC_PURGE_OK purchases=${details.purchases} equipped=${details.equipped} presets=${details.presets} characters_preserved=true`);
    return details;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
purgeLegacyCosmeticDataOnce();

if(!db.prepare('PRAGMA table_info(teams)').all().some(column=>column.name==='name')) {
  db.exec('ALTER TABLE teams ADD COLUMN name TEXT');
}
if(!db.prepare('PRAGMA table_info(asset_rentals)').all().some(column=>column.name==='buff_id')) {
  db.exec('ALTER TABLE asset_rentals ADD COLUMN buff_id TEXT');
}
if(!db.prepare('PRAGMA table_info(bank_accounts)').all().some(column=>column.name==='interest_day')) {
  db.exec('ALTER TABLE bank_accounts ADD COLUMN interest_day TEXT');
}
if(!db.prepare('PRAGMA table_info(player_pets)').all().some(column=>column.name==='nickname')) {
  db.exec('ALTER TABLE player_pets ADD COLUMN nickname TEXT');
}
if(!db.prepare('PRAGMA table_info(airline_companies)').all().some(column=>column.name==='flight_slots')) {
  db.exec('ALTER TABLE airline_companies ADD COLUMN flight_slots INTEGER NOT NULL DEFAULT 1');
}
if(!db.prepare('PRAGMA table_info(airline_companies)').all().some(column=>column.name==='company_level')) {
  db.exec('ALTER TABLE airline_companies ADD COLUMN company_level INTEGER NOT NULL DEFAULT 1');
}
if(!db.prepare('PRAGMA table_info(airline_companies)').all().some(column=>column.name==='upkeep_day')) {
  db.exec('ALTER TABLE airline_companies ADD COLUMN upkeep_day TEXT');
}
if(!db.prepare('PRAGMA table_info(airline_companies)').all().some(column=>column.name==='license_expires_at')) {
  db.exec('ALTER TABLE airline_companies ADD COLUMN license_expires_at INTEGER');
}
if(!db.prepare('PRAGMA table_info(transport_business_companies)').all().some(column=>column.name==='company_level')) {
  db.exec('ALTER TABLE transport_business_companies ADD COLUMN company_level INTEGER NOT NULL DEFAULT 1');
}
if(!db.prepare('PRAGMA table_info(transport_business_companies)').all().some(column=>column.name==='upkeep_day')) {
  db.exec('ALTER TABLE transport_business_companies ADD COLUMN upkeep_day TEXT');
}
if(!db.prepare('PRAGMA table_info(transport_business_companies)').all().some(column=>column.name==='license_expires_at')) {
  db.exec('ALTER TABLE transport_business_companies ADD COLUMN license_expires_at INTEGER');
}
if(!db.prepare('PRAGMA table_info(transport_business_operations)').all().some(column=>column.name==='truck_id')) {
  db.exec('ALTER TABLE transport_business_operations ADD COLUMN truck_id TEXT');
}
if(!db.prepare('PRAGMA table_info(transport_business_companies)').all().some(column=>column.name==='vehicle_id')) {
  db.exec('ALTER TABLE transport_business_companies ADD COLUMN vehicle_id TEXT');
}
if(!db.prepare('PRAGMA table_info(transport_business_operations)').all().some(column=>column.name==='vehicle_id')) {
  db.exec('ALTER TABLE transport_business_operations ADD COLUMN vehicle_id TEXT');
}
if(!db.prepare('PRAGMA table_info(transport_business_operations)').all().some(column=>column.name==='event_id')) {
  db.exec('ALTER TABLE transport_business_operations ADD COLUMN event_id TEXT');
}
if(!db.prepare('PRAGMA table_info(airline_flights)').all().some(column=>column.name==='event_id')) {
  db.exec('ALTER TABLE airline_flights ADD COLUMN event_id TEXT');
}
function migrateTransportBusinessTypesForShipping() {
  const schemaFor=name=>db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name)?.sql||'';
  const tables=['transport_business_companies','transport_business_operations','transport_daily_operations','transport_incidents'];
  if(tables.every(name=>schemaFor(name).includes("'shipping'"))) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(`
      DROP INDEX IF EXISTS idx_transport_business_operations_completion;
      ALTER TABLE transport_business_companies RENAME TO transport_business_companies_legacy;
      ALTER TABLE transport_business_operations RENAME TO transport_business_operations_legacy;
      ALTER TABLE transport_daily_operations RENAME TO transport_daily_operations_legacy;
      ALTER TABLE transport_incidents RENAME TO transport_incidents_legacy;

      CREATE TABLE transport_business_companies (
        guild_id TEXT NOT NULL,user_id TEXT NOT NULL,
        business_type TEXT NOT NULL CHECK (business_type IN ('rail','coach','freight','shipping')),
        company_name TEXT NOT NULL,station_id TEXT,route_id TEXT,vehicle_id TEXT,
        company_level INTEGER NOT NULL DEFAULT 1,upkeep_day TEXT,license_expires_at INTEGER,
        registered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (guild_id,user_id,business_type)
      );
      CREATE TABLE transport_business_operations (
        guild_id TEXT NOT NULL,user_id TEXT NOT NULL,
        business_type TEXT NOT NULL CHECK (business_type IN ('rail','coach','freight','shipping')),
        station_id TEXT NOT NULL,route_id TEXT NOT NULL,vehicle_id TEXT,train_id TEXT,truck_id TEXT,
        gross_revenue INTEGER NOT NULL,operating_cost INTEGER NOT NULL,event_id TEXT,
        started_at INTEGER NOT NULL,completes_at INTEGER NOT NULL,dm_notified_at INTEGER,channel_notified_at INTEGER,
        PRIMARY KEY (guild_id,user_id,business_type)
      );
      CREATE TABLE transport_daily_operations (
        guild_id TEXT NOT NULL,user_id TEXT NOT NULL,
        business_type TEXT NOT NULL CHECK (business_type IN ('airline','rail','coach','freight','shipping')),
        operation_day TEXT NOT NULL,operation_count INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (guild_id,user_id,business_type,operation_day)
      );
      CREATE TABLE transport_incidents (
        guild_id TEXT NOT NULL,user_id TEXT NOT NULL,
        business_type TEXT NOT NULL CHECK (business_type IN ('airline','rail','coach','freight','shipping')),
        route_id TEXT NOT NULL,event_id TEXT NOT NULL,resolution_fee INTEGER NOT NULL,
        created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id,user_id,business_type)
      );
      INSERT INTO transport_business_companies(guild_id,user_id,business_type,company_name,station_id,route_id,vehicle_id,company_level,upkeep_day,license_expires_at,registered_at,updated_at)
        SELECT guild_id,user_id,business_type,company_name,station_id,route_id,vehicle_id,company_level,upkeep_day,license_expires_at,registered_at,updated_at FROM transport_business_companies_legacy;
      INSERT INTO transport_business_operations(guild_id,user_id,business_type,station_id,route_id,vehicle_id,train_id,truck_id,gross_revenue,operating_cost,event_id,started_at,completes_at,dm_notified_at,channel_notified_at)
        SELECT guild_id,user_id,business_type,station_id,route_id,vehicle_id,train_id,truck_id,gross_revenue,operating_cost,event_id,started_at,completes_at,dm_notified_at,channel_notified_at FROM transport_business_operations_legacy;
      INSERT INTO transport_daily_operations(guild_id,user_id,business_type,operation_day,operation_count,updated_at)
        SELECT guild_id,user_id,business_type,operation_day,operation_count,updated_at FROM transport_daily_operations_legacy;
      INSERT INTO transport_incidents(guild_id,user_id,business_type,route_id,event_id,resolution_fee,created_at,expires_at)
        SELECT guild_id,user_id,business_type,route_id,event_id,resolution_fee,created_at,expires_at FROM transport_incidents_legacy;
      DROP TABLE transport_business_companies_legacy;
      DROP TABLE transport_business_operations_legacy;
      DROP TABLE transport_daily_operations_legacy;
      DROP TABLE transport_incidents_legacy;
      CREATE INDEX IF NOT EXISTS idx_transport_business_operations_completion
        ON transport_business_operations(completes_at,dm_notified_at,channel_notified_at);
    `);
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
migrateTransportBusinessTypesForShipping();
if(!db.prepare('PRAGMA table_info(asset_auctions)').all().some(column=>column.name==='last_reminder_at')) {
  db.exec('ALTER TABLE asset_auctions ADD COLUMN last_reminder_at INTEGER');
}
if(!db.prepare('PRAGMA table_info(asset_auctions)').all().some(column=>column.name==='announcement_channel_id')) {
  db.exec('ALTER TABLE asset_auctions ADD COLUMN announcement_channel_id TEXT');
}
if(!db.prepare('PRAGMA table_info(asset_auctions)').all().some(column=>column.name==='announcement_message_id')) {
  db.exec('ALTER TABLE asset_auctions ADD COLUMN announcement_message_id TEXT');
}
if(!db.prepare('PRAGMA table_info(asset_auctions)').all().some(column=>column.name==='current_bidder_guild_id')) {
  db.exec('ALTER TABLE asset_auctions ADD COLUMN current_bidder_guild_id TEXT');
}
if(!db.prepare('PRAGMA table_info(asset_auctions)').all().some(column=>column.name==='superseded_at')) {
  db.exec('ALTER TABLE asset_auctions ADD COLUMN superseded_at INTEGER');
}
if(!db.prepare('PRAGMA table_info(asset_auctions)').all().some(column=>column.name==='superseded_message_deleted_at')) {
  db.exec('ALTER TABLE asset_auctions ADD COLUMN superseded_message_deleted_at INTEGER');
}
function migrateToSingleActiveAssetAuction(now=Date.now()) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const active=db.prepare("SELECT * FROM asset_auctions WHERE status='active' ORDER BY CASE WHEN current_bid>0 THEN 0 ELSE 1 END, starts_at, id").all();
    const [, ...duplicates]=active;
    for(const auction of duplicates) {
      if(auction.current_bidder_id&&auction.current_bid>0) {
        changeBalanceUnlocked(auction.current_bidder_guild_id||auction.guild_id,auction.current_bidder_id,auction.current_bid,'auction_singleton_refund',null,'限時競標整併為全系統單一場次，退回拍賣託管');
      }
      db.prepare("UPDATE asset_auctions SET status='expired',settled_at=?,closed_announced_at=?,superseded_at=? WHERE id=? AND status='active'")
        .run(now,now,now,auction.id);
    }
    db.exec('DROP INDEX IF EXISTS idx_asset_auctions_active_guild');
    db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_asset_auctions_single_active ON asset_auctions(status) WHERE status='active'");
    db.exec('COMMIT');
    return duplicates.length;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
migrateToSingleActiveAssetAuction();
if(!db.prepare('PRAGMA table_info(airline_flights)').all().some(column=>column.name==='dm_notified_at')) {
  db.exec('ALTER TABLE airline_flights ADD COLUMN dm_notified_at INTEGER');
}
if(!db.prepare('PRAGMA table_info(airline_flights)').all().some(column=>column.name==='channel_notified_at')) {
  db.exec('ALTER TABLE airline_flights ADD COLUMN channel_notified_at INTEGER');
}
function migrateAirlineFlightsForSlots() {
  let columns=db.prepare('PRAGMA table_info(airline_flights)').all();
  if(!columns.some(column=>column.name==='id')) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        ALTER TABLE airline_flights RENAME TO airline_flights_legacy;
        CREATE TABLE airline_flights (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          guild_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          flight_slot INTEGER NOT NULL,
          airport_id TEXT NOT NULL,
          aircraft_id TEXT NOT NULL,
          route_id TEXT NOT NULL,
          gross_revenue INTEGER NOT NULL,
          operating_cost INTEGER NOT NULL,
          started_at INTEGER NOT NULL,
          completes_at INTEGER NOT NULL,
          dm_notified_at INTEGER,
          channel_notified_at INTEGER,
          UNIQUE (guild_id,user_id,flight_slot)
        );
        INSERT INTO airline_flights(
          guild_id,user_id,flight_slot,airport_id,aircraft_id,route_id,
          gross_revenue,operating_cost,started_at,completes_at,dm_notified_at,channel_notified_at
        )
        SELECT guild_id,user_id,1,airport_id,aircraft_id,route_id,
          gross_revenue,operating_cost,started_at,completes_at,dm_notified_at,channel_notified_at
        FROM airline_flights_legacy;
        DROP TABLE airline_flights_legacy;
      `);
      db.exec('COMMIT');
    } catch(error) {
      db.exec('ROLLBACK');
      throw error;
    }
    columns=db.prepare('PRAGMA table_info(airline_flights)').all();
  }
  if(!columns.some(column=>column.name==='flight_slot')) {
    db.exec('ALTER TABLE airline_flights ADD COLUMN flight_slot INTEGER NOT NULL DEFAULT 1');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_airline_flights_slot ON airline_flights(guild_id,user_id,flight_slot)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_airline_flights_owner ON airline_flights(guild_id,user_id,completes_at)');
}
migrateAirlineFlightsForSlots();
if(!db.prepare('PRAGMA table_info(web_scratch_tickets)').all().some(column=>column.name==='all_in')) {
  db.exec('ALTER TABLE web_scratch_tickets ADD COLUMN all_in INTEGER NOT NULL DEFAULT 0');
}
if(!db.prepare('PRAGMA table_info(casino_all_in_stats)').all().some(column=>column.name==='hero_trigger_day')) {
  db.exec('ALTER TABLE casino_all_in_stats ADD COLUMN hero_trigger_day TEXT');
}
db.exec(`INSERT OR IGNORE INTO casino_game_wins(guild_id,user_id,game_id,wins)
  SELECT guild_id,user_id,reason,COUNT(*)
  FROM ledger
  WHERE kind='payout' AND delta>0
    AND reason IN ('比大小','射龍門','賽馬','競速','寵物競賽','角子機','大樂透','賓果','大老二','刮刮樂','抽積木','麻將')
  GROUP BY guild_id,user_id,reason`);

function migrateLegacyAmmo(sourceIds,targetId) {
  const placeholders=sourceIds.map(()=>'?').join(',');
  db.exec('BEGIN IMMEDIATE');
  try {
    const rows=db.prepare(`SELECT guild_id,user_id,SUM(quantity) AS quantity FROM player_assets WHERE asset_id IN (${placeholders}) GROUP BY guild_id,user_id`).all(...sourceIds);
    const merge=db.prepare('INSERT INTO player_assets(guild_id,user_id,asset_id,quantity) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id,asset_id) DO UPDATE SET quantity=quantity+excluded.quantity');
    for(const row of rows) merge.run(row.guild_id,row.user_id,targetId,row.quantity);
    db.prepare(`UPDATE asset_market_listings SET asset_id=? WHERE status='active' AND asset_id IN (${placeholders})`).run(targetId,...sourceIds);
    db.prepare(`DELETE FROM player_assets WHERE asset_id IN (${placeholders})`).run(...sourceIds);
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
migrateLegacyAmmo(['ammo_9x19','ammo_45_acp','ammo_57x28','ammo_50ae','ammo_smg'],'ammo_pistol');
migrateLegacyAmmo(['ammo_556_nato','ammo_545x39','ammo_762x39','ammo_762x51_nato','ammo_58x42'],'ammo_rifle');

const INTEGER_WALLET_BALANCE_MIGRATION='2026-08-13-normalize-wallet-balances-to-integers';
function migrateWalletBalancesToIntegers() {
  if(db.prepare('SELECT 1 FROM system_migrations WHERE migration_id=?').get(INTEGER_WALLET_BALANCE_MIGRATION)) return null;
  db.exec('BEGIN IMMEDIATE');
  try {
    const rows=db.prepare("SELECT guild_id,user_id,balance FROM wallets WHERE typeof(balance)<>'integer'").all();
    let repaired=0,skipped=0;
    for(const row of rows) {
      const numeric=Number(row.balance),normalized=Math.trunc(numeric);
      if(!Number.isFinite(numeric)||!Number.isSafeInteger(normalized)||normalized<0) {
        skipped++;
        continue;
      }
      db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(normalized,row.guild_id,row.user_id);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
        .run(row.guild_id,row.user_id,0,normalized,'wallet_repair',null,'修正舊版獎勵造成的小數金幣（小數部分捨去）');
      repaired++;
    }
    db.prepare('INSERT INTO system_migrations(migration_id,details_json) VALUES(?,?)')
      .run(INTEGER_WALLET_BALANCE_MIGRATION,JSON.stringify({repaired,skipped}));
    db.exec('COMMIT');
    if(repaired||skipped) console.log(`Wallet integer migration repaired=${repaired} skipped=${skipped}`);
    return {repaired,skipped};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
migrateWalletBalancesToIntegers();

function ensureWallet(guildId, userId) {
  db.prepare('INSERT OR IGNORE INTO wallets(guild_id,user_id,balance) VALUES(?,?,?)').run(guildId, userId, STARTING);
  return db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(guildId, userId).balance;
}
function balance(g, u) { return ensureWallet(g, u); }
const assetQuantity=(g,u,assetId)=>db.prepare('SELECT quantity FROM player_assets WHERE guild_id=? AND user_id=? AND asset_id=?').get(g,u,assetId)?.quantity||0;
const addAssetQuantity=(g,u,assetId,quantity)=>db.prepare('INSERT INTO player_assets(guild_id,user_id,asset_id,quantity) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id,asset_id) DO UPDATE SET quantity=quantity+excluded.quantity').run(g,u,assetId,quantity);
const setAssetQuantity=(g,u,assetId,quantity)=>db.prepare('UPDATE player_assets SET quantity=? WHERE guild_id=? AND user_id=? AND asset_id=?').run(quantity,g,u,assetId);
function removeAsset(g,u,assetId,{mods=false}={}) {
  db.prepare('DELETE FROM player_assets WHERE guild_id=? AND user_id=? AND asset_id=?').run(g,u,assetId);
  db.prepare('DELETE FROM asset_bonuses WHERE guild_id=? AND user_id=? AND asset_id=?').run(g,u,assetId);
  if(mods) db.prepare('DELETE FROM vehicle_mods WHERE guild_id=? AND user_id=? AND asset_id=?').run(g,u,assetId);
}
function changeBalanceUnlocked(g, u, delta, kind, actor = null, reason = '') {
  const current = ensureWallet(g, u);
  if(!Number.isSafeInteger(current)||!Number.isSafeInteger(delta)) throw new Error('金額計算異常，交易已取消');
  const next = current + delta;
  if(!Number.isSafeInteger(next)) throw new Error('金額超出安全範圍，交易已取消');
  if (next < 0) throw new Error('金幣不足');
  db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next, g, u);
  db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
    .run(g, u, delta, next, kind, actor, reason);
  trackComebackProgress(g,u,current,next,delta,kind);
  return next;
}
function changeBalance(g, u, delta, kind, actor = null, reason = '') {
  db.exec('BEGIN IMMEDIATE');
  try {
    const next=changeBalanceUnlocked(g,u,delta,kind,actor,reason);
    db.exec('COMMIT');
    return next;
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
const JAIL_BRIBE_COST=5_000_000;
const JAIL_BRIBE_REFUSAL_CHANCE=0.35;
const jailExitMethods={
  keys:{emoji:'🔑',label:'偷獄警鑰匙',chance:45,failureMs:60_000,successText:'你趁獄警交班時摸走鑰匙，無聲地打開牢門逃出小黑屋。',failureText:'獄警在巡邏時發現鑰匙不見，把你押回牢房。'},
  tunnel:{emoji:'⛏️',label:'挖地道',chance:60,failureMs:120_000,successText:'你沿著鬆動牆角挖出地道，從排水口鑽出監獄。',failureText:'地道在最後一段坍塌，巡邏隊循著聲響把你抓回去。'},
  riot:{emoji:'🚨',label:'發起監獄暴動',chance:75,failureMs:180_000,successText:'你點燃監獄暴動，趁獄警忙著控制場面時混入人群逃走。',failureText:'鎮暴隊迅速壓制現場，你被單獨押回小黑屋。'}
};
function jailExitRows(releaseAt) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`jail_exit:${releaseAt}:bribe`).setLabel(`賄賂獄警 ${JAIL_BRIBE_COST.toLocaleString()}`).setEmoji('💰').setStyle(ButtonStyle.Success),
    ...Object.entries(jailExitMethods).map(([methodId,method])=>new ButtonBuilder().setCustomId(`jail_exit:${releaseAt}:${methodId}`).setLabel(`${method.label} ${method.chance}%`).setEmoji(method.emoji).setStyle(methodId==='riot'?ButtonStyle.Danger:ButtonStyle.Primary))
  )];
}
function jailExitPromptText(releaseAt,{plural=false}={}) {
  const subject=plural?'被捕的玩家可各自':'你可以';
  return `\n\n**🔒 小黑屋處置｜立即選擇**\n${subject}點選下方按鈕：\n💰 賄賂獄警 **${fmt(JAIL_BRIBE_COST)}**：**65%** 立即出獄；**35%** 金錢會被沒收但不放人。\n🔑 偷獄警鑰匙：成功 **45%**｜失敗刑期 +1 分鐘。\n⛏️ 挖地道：成功 **60%**｜失敗刑期 +2 分鐘。\n🚨 發起監獄暴動：成功 **75%**｜失敗刑期 +3 分鐘。\n\n逃獄三種方式每次服刑僅能選擇一次；賄賂可另行嘗試。剩餘刑期：**${jailText(Math.max(0,releaseAt-Date.now()))}**。`;
}
function bribeJailGuard(g,u,expectedReleaseAt) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const jail=db.prepare('SELECT release_at FROM jail WHERE guild_id=? AND user_id=?').get(g,u);
    if(!jail||Number(jail.release_at)!==expectedReleaseAt||Number(jail.release_at)<=Date.now()) throw new Error('這次小黑屋處置已失效，請重新進行遊戲');
    const current=ensureWallet(g,u);
    if(current<JAIL_BRIBE_COST) throw new Error(`賄賂獄警需要 ${fmt(JAIL_BRIBE_COST)}，你的金幣不足`);
    const next=changeBalanceUnlocked(g,u,-JAIL_BRIBE_COST,'bribe',u,'賄賂獄警｜35% 機率沒收不放人');
    const released=Math.random()>=JAIL_BRIBE_REFUSAL_CHANCE;
    if(released) releaseFromJail(g,u);
    db.exec('COMMIT');
    return {next,released};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function attemptJailExit(g,u,expectedReleaseAt,methodId) {
  const method=jailExitMethods[methodId];
  if(!method) throw new Error('找不到這個逃獄方式');
  db.exec('BEGIN IMMEDIATE');
  try {
    const jail=db.prepare('SELECT release_at FROM jail WHERE guild_id=? AND user_id=?').get(g,u);
    if(!jail||Number(jail.release_at)!==expectedReleaseAt||Number(jail.release_at)<=Date.now()) throw new Error('這次小黑屋處置已失效，請重新進行遊戲');
    const used=db.prepare('SELECT used FROM jail_escape WHERE guild_id=? AND user_id=?').get(g,u)?.used||0;
    if(used) throw new Error('這次服刑已經嘗試過逃獄；可改用賄賂獄警立即出獄');
    db.prepare('INSERT INTO jail_escape(guild_id,user_id,used) VALUES(?,?,1) ON CONFLICT(guild_id,user_id) DO UPDATE SET used=1').run(g,u);
    const success=Math.random()*100<method.chance;
    const releaseAt=success?0:Number(jail.release_at)+method.failureMs;
    if(success) releaseFromJail(g,u);
    else db.prepare('UPDATE jail SET release_at=? WHERE guild_id=? AND user_id=?').run(releaseAt,g,u);
    db.exec('COMMIT');
    return {method,success,releaseAt};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function ownsCosmetic(g,u,cosmeticId) {
  const item=cosmeticById[cosmeticId];
  return Boolean(item&&(item.starter||db.prepare('SELECT 1 FROM player_cosmetics WHERE guild_id=? AND user_id=? AND cosmetic_id=?').get(g,u,cosmeticId)));
}
function playerAppearance(g,u) {
  const appearance={...defaultAppearance};
  for(const row of db.prepare('SELECT slot,cosmetic_id FROM player_appearance WHERE guild_id=? AND user_id=?').all(g,u)) {
    if(COSMETIC_SLOTS.includes(row.slot)) appearance[row.slot]=row.cosmetic_id||null;
  }
  return appearance;
}
function appearanceSummary(g,u) {
  const equipped=equippedCharacterStyle(g,u);
  return equipped?`${equipped.character.name}・${equipped.style.name}`:'尚未設定';
}
const characterCosmetics=cosmeticCatalog.filter(item=>item.slot==='character');
const characterCosmeticById=Object.fromEntries(characterCosmetics.map(item=>[item.id,item]));
function characterStyleImageUrl(imageFile) {
  return `/appearance-styles/${String(imageFile).split('/').map(encodeURIComponent).join('/')}`;
}
function characterBaseStyle(character) {
  return {id:`base:${character.id}`,characterId:character.id,name:'經典造型',image:`/appearance/characters/${character.image}`,base:true,active:true};
}
function characterUploadedStyles(g,characterId,{includeInactive=false}={}) {
  const rows=db.prepare(`SELECT style_id,character_id,name,image_file,mime_type,active,created_by,created_at,updated_at FROM character_styles
    WHERE guild_id=? AND character_id=? ${includeInactive?'':'AND active=1'} ORDER BY created_at DESC`).all(g,characterId);
  return rows.map(row=>({id:row.style_id,characterId:row.character_id,name:row.name,image:characterStyleImageUrl(row.image_file),base:false,active:Boolean(row.active),createdBy:row.created_by,createdAt:row.created_at,updatedAt:row.updated_at}));
}
function characterStyleById(g,characterId,styleId,{includeInactive=false}={}) {
  const character=characterCosmeticById[characterId];
  if(!character) return null;
  if(styleId===`base:${characterId}`) return characterBaseStyle(character);
  return characterUploadedStyles(g,characterId,{includeInactive}).find(style=>style.id===styleId)||null;
}
function equippedCharacterStyle(g,u) {
  const legacy=playerAppearance(g,u),fallbackCharacter=characterCosmeticById[legacy.character]||characterCosmetics[0];
  const row=db.prepare('SELECT character_id,style_id FROM player_character_styles WHERE guild_id=? AND user_id=?').get(g,u);
  const character=characterCosmeticById[row?.character_id]||fallbackCharacter;
  const style=characterStyleById(g,character.id,row?.style_id)||characterBaseStyle(character);
  return {character,style};
}
function equipCharacterStyle(g,u,characterId,styleId) {
  const character=characterCosmeticById[characterId];
  if(!character) throw new Error('找不到指定角色');
  if(!ownsCosmetic(g,u,characterId)) throw new Error(`尚未擁有「${character.name}」角色`);
  const style=characterStyleById(g,characterId,styleId);
  if(!style) throw new Error('這個角色造型不存在或已停用');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT INTO player_character_styles(guild_id,user_id,character_id,style_id) VALUES(?,?,?,?)
      ON CONFLICT(guild_id,user_id) DO UPDATE SET character_id=excluded.character_id,style_id=excluded.style_id,updated_at=CURRENT_TIMESTAMP`).run(g,u,characterId,styleId);
    db.prepare(`INSERT INTO player_appearance(guild_id,user_id,slot,cosmetic_id) VALUES(?,?,'character',?)
      ON CONFLICT(guild_id,user_id,slot) DO UPDATE SET cosmetic_id=excluded.cosmetic_id,updated_at=CURRENT_TIMESTAMP`).run(g,u,characterId);
    db.exec('COMMIT');
    return {character,style};
  } catch(error) { db.exec('ROLLBACK');throw error; }
}
function purchaseCharacterCosmetic(g,u,characterId) {
  const character=characterCosmeticById[characterId];
  if(!character) throw new Error('找不到指定角色');
  if(character.starter||!Number.isSafeInteger(character.price)||character.price<=0) throw new Error('這是初始完整造型，已可直接使用');
  if(ownsCosmetic(g,u,characterId)) throw new Error(`已擁有「${character.name}」角色`);
  const style=characterBaseStyle(character);
  db.exec('BEGIN IMMEDIATE');
  try {
    const owned=db.prepare('INSERT OR IGNORE INTO player_cosmetics(guild_id,user_id,cosmetic_id) VALUES(?,?,?)').run(g,u,characterId);
    if(!owned.changes) throw new Error(`已擁有「${character.name}」角色`);
    const next=changeBalanceUnlocked(g,u,-character.price,'cosmetic_purchase',u,`購入完整角色造型：${character.name}`);
    db.prepare(`INSERT INTO player_character_styles(guild_id,user_id,character_id,style_id) VALUES(?,?,?,?)
      ON CONFLICT(guild_id,user_id) DO UPDATE SET character_id=excluded.character_id,style_id=excluded.style_id,updated_at=CURRENT_TIMESTAMP`).run(g,u,characterId,style.id);
    db.prepare(`INSERT INTO player_appearance(guild_id,user_id,slot,cosmetic_id) VALUES(?,?,'character',?)
      ON CONFLICT(guild_id,user_id,slot) DO UPDATE SET cosmetic_id=excluded.cosmetic_id,updated_at=CURRENT_TIMESTAMP`).run(g,u,characterId);
    db.exec('COMMIT');
    return {character,style,balance:next};
  } catch(error) { db.exec('ROLLBACK');throw error; }
}
function characterStyleAttachment(g,character,style) {
  let file=null;
  if(style.base) file=resolve(ACTIVITY_STATIC_ROOT,'appearance','characters',character.image);
  else {
    const row=db.prepare('SELECT image_file FROM character_styles WHERE guild_id=? AND character_id=? AND style_id=? AND active=1').get(g,character.id,style.id);
    const relative=String(row?.image_file||'');
    if(relative.startsWith(`${g}/${character.id}/`)) file=resolve(CHARACTER_STYLE_ROOT,...relative.split('/'));
  }
  if(!file||!existsSync(file)) return null;
  return {file,name:`appearance-${character.id}${extname(file)||'.png'}`};
}
function appearanceStyleOptions(styles,selectedStyleId) {
  const selected=styles.find(style=>style.id===selectedStyleId),options=styles.slice(0,25);
  if(selected&&!options.some(style=>style.id===selected.id)) options[options.length-1]=selected;
  return options;
}
function appearanceDiscordPayload(g,u,characterId=null,styleId=null,notice='') {
  const equipped=equippedCharacterStyle(g,u),character=characterCosmeticById[characterId]||equipped.character||characterCosmetics[0];
  const styles=[characterBaseStyle(character),...characterUploadedStyles(g,character.id)],style=styles.find(entry=>entry.id===styleId)||characterStyleById(g,character.id,equipped.character.id===character.id?equipped.style.id:null)||styles[0];
  const owned=ownsCosmetic(g,u,character.id),isEquipped=equipped.character.id===character.id&&equipped.style.id===style.id;
  const purchasePrice=Number.isSafeInteger(character.price)&&character.price>0?character.price:null;
  const embed=new EmbedBuilder().setColor(owned?0xD7A4FF:0xF3CA70).setTitle(`${character.icon||'✨'} 角色造型｜${character.name}`).setDescription(`${notice?`${notice}\n\n`:''}${character.theme}｜完整角色外觀\n\n${owned?'✅ **已永久持有**｜可自由套用這名角色的完整造型。':purchasePrice?`🔒 **尚未持有**｜售價 **${fmt(purchasePrice)} 金幣**。`:'✅ 初始角色｜已可直接使用。'}\n目前金庫：**${fmt(balance(g,u))} 金幣**`).addFields(
    {name:'👗 目前預覽',value:`${style.name}${style.base?'（經典造型）':'（管理員發布）'}`,inline:true},
    {name:'📌 使用狀態',value:isEquipped?'目前正在使用':'可預覽或套用',inline:true},
    {name:'🛡️ 規則',value:'完整角色外觀只影響展示，不提供遊戲數值加成。',inline:false}
  ).setFooter({text:'Discord 原生造型面板｜只有開啟面板的玩家能操作'});
  const attachment=characterStyleAttachment(g,character,style),files=attachment?[new AttachmentBuilder(attachment.file,{name:attachment.name})]:[];
  if(attachment) embed.setImage(`attachment://${attachment.name}`);
  const characterOptions=characterCosmetics.slice(0,25).map(entry=>({
    label:`${entry.icon||'✨'} ${entry.name}`.slice(0,100),value:entry.id,default:entry.id===character.id,
    description:(ownsCosmetic(g,u,entry.id)?`已擁有｜${characterUploadedStyles(g,entry.id).length+1} 款完整造型`:entry.price>0?`售價 ${fmt(entry.price)} 金幣`:'初始完整角色').slice(0,100)
  }));
  const styleOptions=appearanceStyleOptions(styles,style.id).map(entry=>({label:entry.name.slice(0,100),value:entry.id,default:entry.id===style.id,description:(entry.base?'系統經典造型':'管理員發布的完整造型').slice(0,100)}));
  const components=[
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`appearance_character:${u}`).setPlaceholder('選擇要預覽或購買的角色').addOptions(characterOptions)),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`appearance_style:${u}:${character.id}`).setPlaceholder('選擇這名角色的完整造型').addOptions(styleOptions))
  ];
  const actions=[];
  if(!owned&&purchasePrice) actions.push(new ButtonBuilder().setCustomId(`appearance_purchase:${u}:${character.id}`).setLabel(`購買並套用｜${fmt(purchasePrice)}`).setEmoji('🛍️').setStyle(ButtonStyle.Success));
  if(owned) actions.push(new ButtonBuilder().setCustomId(`appearance_equip:${u}:${character.id}:${style.id}`).setLabel(isEquipped?'目前正在使用':'套用這個完整造型').setEmoji(isEquipped?'✅':'✨').setStyle(isEquipped?ButtonStyle.Secondary:ButtonStyle.Primary).setDisabled(isEquipped));
  components.push(new ActionRowBuilder().addComponents(actions));
  return {embeds:[embed],components,files,attachments:[]};
}
async function handleDiscordAppearanceInteraction(i) {
  const parts=i.customId.split(':'),ownerId=parts[1];
  if(i.user.id!==ownerId) return i.reply({content:'⚠️ 這是其他玩家的角色造型面板，請使用 `/玩家 造型` 開啟自己的面板。',ephemeral:true});
  const g=i.guildId;
  try {
    await i.deferUpdate();
    if(i.isStringSelectMenu()&&parts[0]==='appearance_character') return i.editReply(appearanceDiscordPayload(g,ownerId,i.values[0],null,'👁️ 已切換角色預覽。'));
    if(i.isStringSelectMenu()&&parts[0]==='appearance_style') {
      const characterId=parts[2],styleId=i.values[0];
      if(!characterCosmeticById[characterId]||!characterStyleById(g,characterId,styleId)) throw new Error('找不到這個完整造型，請重新選擇');
      return i.editReply(appearanceDiscordPayload(g,ownerId,characterId,styleId,'👁️ 已切換完整造型預覽。'));
    }
    if(i.isButton()&&parts[0]==='appearance_purchase') {
      const result=purchaseCharacterCosmetic(g,ownerId,parts[2]);
      return i.editReply(appearanceDiscordPayload(g,ownerId,result.character.id,result.style.id,`✅ 已購入並套用 **${result.character.name}｜${result.style.name}**，支付 **${fmt(result.character.price)} 金幣**。`));
    }
    if(i.isButton()&&parts[0]==='appearance_equip') {
      const result=equipCharacterStyle(g,ownerId,parts[2],parts.slice(3).join(':'));
      return i.editReply(appearanceDiscordPayload(g,ownerId,result.character.id,result.style.id,`✅ 已套用 **${result.character.name}｜${result.style.name}**。`));
    }
    throw new Error('找不到這個造型操作');
  } catch(error) {
    console.error(`Discord 角色造型互動失敗 guild=${g} user=${ownerId}: ${error.stack||error.message}`);
    return i.followUp({content:`⚠️ ${error.message}`,ephemeral:true}).catch(()=>null);
  }
}
function decodeCharacterStyleImage(dataUrl) {
  const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl||''));
  if(!match) throw new Error('圖片只支援 PNG、JPG 或 WebP');
  const buffer=Buffer.from(match[2],'base64');
  if(!buffer.length||buffer.length>8*1024*1024) throw new Error('圖片大小必須介於 1 Byte 到 8 MB');
  const type=match[1],valid=type==='png'?buffer.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):type==='jpeg'?buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff:buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP';
  if(!valid) throw new Error('圖片內容與副檔名不一致');
  return {buffer,mimeType:type==='jpeg'?'image/jpeg':`image/${type}`,extension:type==='jpeg'?'jpg':type};
}
function uploadCharacterStyle(g,u,{characterId,name,imageData}) {
  const character=characterCosmeticById[String(characterId||'')];
  if(!character) throw new Error('請選擇有效角色');
  const trimmed=String(name||'').trim().replace(/\s+/g,' ').slice(0,40);
  if(!trimmed) throw new Error('請輸入造型名稱');
  const image=decodeCharacterStyleImage(imageData),styleId=randomUUID(),relative=`${g}/${character.id}/${styleId}.${image.extension}`,file=resolve(CHARACTER_STYLE_ROOT,...relative.split('/'));
  mkdirSync(resolve(CHARACTER_STYLE_ROOT,g,character.id),{recursive:true});
  writeFileSync(file,image.buffer,{flag:'wx'});
  try {
    db.prepare('INSERT INTO character_styles(style_id,guild_id,character_id,name,image_file,mime_type,created_by) VALUES(?,?,?,?,?,?,?)')
      .run(styleId,g,character.id,trimmed,relative,image.mimeType,u);
  } catch(error) { try { unlinkSync(file); } catch {} throw error; }
  return {id:styleId,characterId:character.id,name:trimmed,image:characterStyleImageUrl(relative),base:false,active:true};
}
function setCharacterStyleActive(g,styleId,active) {
  const result=db.prepare('UPDATE character_styles SET active=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND style_id=?').run(active?1:0,g,String(styleId||''));
  if(Number(result.changes)!==1) throw new Error('找不到指定的角色造型');
}
function casinoVaultBalance(g) {
  db.prepare('INSERT OR IGNORE INTO casino_vault(guild_id,balance) VALUES(?,0)').run(g);
  return db.prepare('SELECT balance FROM casino_vault WHERE guild_id=?').get(g).balance;
}
function changeCasinoVaultUnlocked(g,delta,kind,userId=null,reason='') {
  db.prepare('INSERT OR IGNORE INTO casino_vault(guild_id,balance) VALUES(?,0)').run(g);
  const current=db.prepare('SELECT balance FROM casino_vault WHERE guild_id=?').get(g).balance;
  const next=current+delta;
  if(next<0) throw new Error('賭場寶庫餘額不足');
  db.prepare('UPDATE casino_vault SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=?').run(next,g);
  db.prepare('INSERT INTO casino_vault_ledger(guild_id,delta,balance_after,kind,user_id,reason) VALUES(?,?,?,?,?,?)').run(g,delta,next,kind,userId,reason);
  return next;
}
function changeCasinoVault(g,delta,kind,userId=null,reason='') {
  db.exec('BEGIN IMMEDIATE');
  try {
    const next=changeCasinoVaultUnlocked(g,delta,kind,userId,reason);
    db.exec('COMMIT');
    return next;
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
const WORLD_BOSS_MAX_HP=9_000_000;
const WORLD_BOSS_RESPAWN_MS=2*60*60*1000;
const WORLD_BOSS_ATTACK_COOLDOWN_MS=30*1000;
const WORLD_BOSS_STAMINA_COST=25;
const WORLD_BOSS_TAIPEI_OFFSET_MS=8*60*60*1000;
const WORLD_BOSS_WEEKDAY_WINDOWS=[[12,14],[18,20]];
const WORLD_BOSS_WEEKEND_WINDOWS=[[10,12],[14,16],[18,20]];
const WORLD_BOSS_DEFINITION={id:'neon_tide_behemoth',name:'霓虹黑潮・巨獸',emoji:'🌊',description:'從澳門外海霓虹風暴中現身的巨型異獸，正在吞噬賭城的能量核心。'};
const WORLD_BOSS_IMAGE='world_boss/neon-tide-behemoth.png';
function worldBossWindowsForTaipeiDate(taipeiDate) {
  return [0,6].includes(taipeiDate.getUTCDay())?WORLD_BOSS_WEEKEND_WINDOWS:WORLD_BOSS_WEEKDAY_WINDOWS;
}
function worldBossWindowAt(now=Date.now()) {
  const taipeiNow=new Date(now+WORLD_BOSS_TAIPEI_OFFSET_MS);
  const dayStart=Date.UTC(taipeiNow.getUTCFullYear(),taipeiNow.getUTCMonth(),taipeiNow.getUTCDate())-WORLD_BOSS_TAIPEI_OFFSET_MS;
  const minute=taipeiNow.getUTCHours()*60+taipeiNow.getUTCMinutes();
  const windows=worldBossWindowsForTaipeiDate(taipeiNow);
  const active=windows.find(([startHour,endHour])=>minute>=startHour*60&&minute<endHour*60);
  if(active) {
    const [startHour,endHour]=active;
    const nextStart=windows.find(([startHour])=>startHour*60>minute)?.[0];
    return {active:true,startAt:dayStart+startHour*60*60*1000,endAt:dayStart+endHour*60*60*1000,nextAt:nextStart?dayStart+nextStart*60*60*1000:worldBossNextWindowAfter(dayStart+24*60*60*1000)};
  }
  return {active:false,nextAt:worldBossNextWindowAfter(now)};
}
function worldBossNextWindowAfter(now) {
  const taipeiNow=new Date(now+WORLD_BOSS_TAIPEI_OFFSET_MS);
  for(let offset=0;offset<8;offset++) {
    const date=new Date(Date.UTC(taipeiNow.getUTCFullYear(),taipeiNow.getUTCMonth(),taipeiNow.getUTCDate()+offset));
    const dayStart=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-WORLD_BOSS_TAIPEI_OFFSET_MS;
    for(const [startHour] of worldBossWindowsForTaipeiDate(date)) {
      const startAt=dayStart+startHour*60*60*1000;
      if(startAt>now) return startAt;
    }
  }
  return now+24*60*60*1000;
}
function worldBossRow(g) {
  return db.prepare('SELECT * FROM world_bosses WHERE guild_id=?').get(g)||null;
}
function worldBossCooldownUntil(boss) {
  if(!boss||boss.status==='active') return 0;
  return Number(boss.defeated_at||boss.expires_at||0)+WORLD_BOSS_RESPAWN_MS;
}
function worldBossForGuild(g,{spawn=true}={}) {
  let boss=worldBossRow(g),now=Date.now(),window=worldBossWindowAt(now);
  if(boss?.status==='active'&&(!window.active||boss.started_at<window.startAt||now>=window.endAt)) {
    db.prepare("UPDATE world_bosses SET status='escaped' WHERE guild_id=? AND status='active'").run(g);
    boss=worldBossRow(g);
  }
  if(boss?.status==='active'&&boss.expires_at!==window.endAt) {
    db.prepare("UPDATE world_bosses SET expires_at=? WHERE guild_id=? AND status='active'").run(window.endAt,g);
    boss=worldBossRow(g);
  }
  if(boss?.status==='active'||!spawn) return boss;
  if(!window.active) return boss?{...boss,cooldown_until:Math.max(worldBossCooldownUntil(boss),window.nextAt)}:null;
  if(boss&&Number(boss.expires_at)>=window.startAt) return {...boss,cooldown_until:window.nextAt};
  const cooldownUntil=worldBossCooldownUntil(boss);
  if(cooldownUntil>now) return {...boss,cooldown_until:cooldownUntil};
  const vault=casinoVaultBalance(g);
  const rewardPool=Math.min(8_000_000,Math.max(1_000_000,Math.floor(vault*0.001)));
  const created={
    guildId:g,bossId:`${WORLD_BOSS_DEFINITION.id}_${now.toString(36)}`,name:WORLD_BOSS_DEFINITION.name,
    maxHp:WORLD_BOSS_MAX_HP,currentHp:WORLD_BOSS_MAX_HP,rewardPool,status:'active',startedAt:window.startAt,expiresAt:window.endAt
  };
  db.prepare(`INSERT INTO world_bosses(guild_id,boss_id,name,max_hp,current_hp,reward_pool,status,started_at,expires_at,defeated_at,last_killer_id)
    VALUES(?,?,?,?,?,?,?,?,?,NULL,NULL)
    ON CONFLICT(guild_id) DO UPDATE SET boss_id=excluded.boss_id,name=excluded.name,max_hp=excluded.max_hp,current_hp=excluded.current_hp,reward_pool=excluded.reward_pool,status=excluded.status,started_at=excluded.started_at,expires_at=excluded.expires_at,defeated_at=NULL,last_killer_id=NULL`)
    .run(created.guildId,created.bossId,created.name,created.maxHp,created.currentHp,created.rewardPool,created.status,created.startedAt,created.expiresAt);
  return worldBossRow(g);
}
function worldBossContribution(g,bossId,u) {
  return db.prepare('SELECT * FROM world_boss_contributions WHERE guild_id=? AND boss_id=? AND user_id=?').get(g,bossId,u)||null;
}
function worldBossDamage(g,u) {
  const assetValue=assetsOf(g,u).reduce((sum,row)=>sum+(assetCatalog[row.asset_id]?.price||0)*Number(row.quantity||0),0);
  const assetPower=Math.min(70_000,Math.floor(assetValue/25_000));
  const critical=Math.random()<0.12;
  const damage=(85_000+assetPower+Math.floor(Math.random()*45_001))*(critical?2:1);
  return {damage,critical,assetPower};
}
function worldBossAttack(g,u) {
  const boss=worldBossForGuild(g,{spawn:false});
  if(!boss||boss.status!=='active') throw new Error('目前沒有可挑戰的世界首領，請稍後再查看。');
  if(!worldBossWindowAt().active||Date.now()>=boss.expires_at) { worldBossForGuild(g); throw new Error('本期世界首領已撤離，請等待下一個固定時段。'); }
  if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前無法參與世界首領討伐。');
  const currentStamina=stamina(g,u);
  if(currentStamina<WORLD_BOSS_STAMINA_COST) throw new Error(`體力不足，需要 ${WORLD_BOSS_STAMINA_COST} 點。`);
  const contribution=worldBossContribution(g,boss.boss_id,u),remainingCooldown=(contribution?.last_attack_at||0)+WORLD_BOSS_ATTACK_COOLDOWN_MS-Date.now();
  if(remainingCooldown>0) throw new Error(`攻擊冷卻中，請於 ${Math.ceil(remainingCooldown/1000)} 秒後再試。`);
  const hit=worldBossDamage(g,u),now=Date.now();
  let defeated=false,rewards=[],payoutPool=0;
  let dealtDamage=0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const locked=worldBossRow(g);
    if(!locked||locked.status!=='active') throw new Error('世界首領已被其他玩家擊敗。');
    const lockedContribution=worldBossContribution(g,locked.boss_id,u),lockedCooldown=(lockedContribution?.last_attack_at||0)+WORLD_BOSS_ATTACK_COOLDOWN_MS-now;
    if(lockedCooldown>0) throw new Error(`攻擊冷卻中，請於 ${Math.ceil(lockedCooldown/1000)} 秒後再試。`);
    const dealt=Math.min(Number(locked.current_hp),hit.damage);
    dealtDamage=dealt;
    db.prepare('UPDATE player_stats SET stamina=stamina-? WHERE guild_id=? AND user_id=?').run(WORLD_BOSS_STAMINA_COST,g,u);
    db.prepare(`INSERT INTO world_boss_contributions(guild_id,boss_id,user_id,damage,attack_count,last_attack_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(guild_id,boss_id,user_id) DO UPDATE SET damage=damage+excluded.damage,attack_count=attack_count+1,last_attack_at=excluded.last_attack_at`)
      .run(g,locked.boss_id,u,dealt,1,now);
    const hpAfter=Math.max(0,Number(locked.current_hp)-dealt);
    db.prepare('UPDATE world_bosses SET current_hp=? WHERE guild_id=? AND boss_id=? AND status=\'active\'').run(hpAfter,g,locked.boss_id);
    if(hpAfter===0) {
      defeated=true;
      const rows=db.prepare('SELECT user_id,damage FROM world_boss_contributions WHERE guild_id=? AND boss_id=? ORDER BY damage DESC').all(g,locked.boss_id);
      const totalDamage=rows.reduce((sum,row)=>sum+Number(row.damage),0),available=Math.max(0,casinoVaultBalance(g));
      payoutPool=Math.min(Number(locked.reward_pool),available);
      const killerBonus=Math.min(500_000,Math.floor(payoutPool*0.10)),contributionPool=payoutPool-killerBonus;
      for(const row of rows) {
        const reward=Math.floor(contributionPool*Number(row.damage)/Math.max(1,totalDamage))+(row.user_id===u?killerBonus:0);
        if(reward>0) {
          changeBalanceUnlocked(g,row.user_id,reward,'world_boss_reward',u,`世界首領 ${locked.name} 討伐獎勵`);
          db.prepare('UPDATE world_boss_contributions SET reward=? WHERE guild_id=? AND boss_id=? AND user_id=?').run(reward,g,locked.boss_id,row.user_id);
        }
        rewards.push({userId:row.user_id,damage:Number(row.damage),reward});
      }
      if(payoutPool>0) changeCasinoVaultUnlocked(g,-payoutPool,'world_boss_reward',u,`世界首領 ${locked.name} 討伐獎勵池`);
      db.prepare("UPDATE world_bosses SET status='defeated',defeated_at=?,last_killer_id=? WHERE guild_id=? AND boss_id=?").run(now,u,g,locked.boss_id);
    }
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  const updated=worldBossRow(g),mine=worldBossContribution(g,boss.boss_id,u);
  return {boss:updated,damage:dealtDamage,critical:hit.critical,defeated,rewards,payoutPool,mine};
}
function worldBossHpBar(boss) {
  const size=14,filled=Math.max(0,Math.min(size,Math.ceil(Number(boss.current_hp)/Math.max(1,Number(boss.max_hp))*size)));
  return `${'🟥'.repeat(filled)}${'⬛'.repeat(size-filled)}`;
}
function worldBossEmbed(g,u,boss=worldBossForGuild(g),notice='') {
  if(!boss||boss.status!=='active') {
    const cooldown=Number(boss?.cooldown_until||Math.max(worldBossCooldownUntil(boss),worldBossWindowAt().nextAt));
    const text=cooldown>Date.now()?`下一位世界首領將在 <t:${Math.floor(cooldown/1000)}:R> 集結。`:'世界首領正在集結，按下重新整理呼叫下一場討伐。';
    return new EmbedBuilder().setColor(0x455A64).setTitle('🌐 世界首領').setDescription(`${notice?`${notice}\n\n`:''}${text}\n\n討伐成功時，獎勵會從賭場中央寶庫依傷害比例發放，最後一擊另有額外獎勵。`);
  }
  const leaderboard=db.prepare('SELECT user_id,damage,reward FROM world_boss_contributions WHERE guild_id=? AND boss_id=? ORDER BY damage DESC LIMIT 5').all(g,boss.boss_id);
  const mine=worldBossContribution(g,boss.boss_id,u),cooldown=(mine?.last_attack_at||0)+WORLD_BOSS_ATTACK_COOLDOWN_MS-Date.now();
  const ranks=leaderboard.length?leaderboard.map((row,index)=>`#${index+1} <@${row.user_id}>｜**${fmt(row.damage)}** 傷害`).join('\n'):'尚未有人造成傷害。';
  return new EmbedBuilder().setColor(0x5B2C83).setTitle(`${WORLD_BOSS_DEFINITION.emoji} 世界首領｜${boss.name}`)
    .setDescription(`${notice?`${notice}\n\n`:''}${WORLD_BOSS_DEFINITION.description}\n\n**生命值**：${worldBossHpBar(boss)}\n**${fmt(boss.current_hp)} / ${fmt(boss.max_hp)} HP**\n\n⏳ 撤離倒數：<t:${Math.floor(boss.expires_at/1000)}:R>\n🎁 獎勵池：**${fmt(boss.reward_pool)}**（取自賭場中央寶庫）\n⚡ 每次攻擊：${WORLD_BOSS_STAMINA_COST} 體力｜冷卻 ${WORLD_BOSS_ATTACK_COOLDOWN_MS/1000} 秒\n\n**你的貢獻**：**${fmt(mine?.damage||0)}** 傷害｜${cooldown>0?`下次攻擊 <t:${Math.floor((Date.now()+cooldown)/1000)}:R>`:'可以發動攻擊'}\n\n**傷害排行**\n${ranks}`)
    .setFooter({text:'固定時間（台北）：平日 12–14、18–20；週末 10–12、14–16、18–20。'});
}
function worldBossComponents(g,u,boss=worldBossForGuild(g)) {
  const mine=boss?.status==='active'?worldBossContribution(g,boss.boss_id,u):null;
  const disabled=!boss||boss.status!=='active'||Date.now()>=boss.expires_at||((mine?.last_attack_at||0)+WORLD_BOSS_ATTACK_COOLDOWN_MS>Date.now())||stamina(g,u)<WORLD_BOSS_STAMINA_COST;
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('world_boss_attack').setLabel(`挑戰首領｜${WORLD_BOSS_STAMINA_COST} 體力`).setEmoji('⚔️').setStyle(ButtonStyle.Danger).setDisabled(disabled),
    new ButtonBuilder().setCustomId('world_boss_refresh').setLabel('重新整理').setEmoji('🔄').setStyle(ButtonStyle.Secondary)
  )];
}
function worldBossPayload(g,u,boss=worldBossForGuild(g),notice='') {
  const embed=worldBossEmbed(g,u,boss,notice);
  const payload={embeds:[embed],components:worldBossComponents(g,u,boss)};
  if(boss?.status==='active'&&existsSync(assetPath(WORLD_BOSS_IMAGE))) {
    const imageName='world-boss-neon-tide-behemoth.png';
    embed.setImage(`attachment://${imageName}`);
    payload.files=[new AttachmentBuilder(assetPath(WORLD_BOSS_IMAGE),{name:imageName})];
  }
  return payload;
}
const playerTransferFee=amount=>Math.max(1,Math.ceil(amount*PLAYER_TRANSFER_FEE_RATE));
function createPlayerTransfer(g,senderId,recipientId,amount) {
  if(!Number.isSafeInteger(amount)||amount<1) throw new Error('轉帳金額必須是正整數，且不可超出 JavaScript 安全整數範圍');
  if(senderId===recipientId) throw new Error('不能轉帳給自己');
  const fee=playerTransferFee(amount),totalCharged=amount+fee;
  if(!Number.isSafeInteger(totalCharged)) throw new Error('轉帳金額超出安全範圍');
  db.exec('BEGIN IMMEDIATE');
  try {
    const senderBefore=balance(g,senderId);
    if(senderBefore<totalCharged) throw new Error(`金幣不足：轉帳與 2% 手續費合計需要 ${totalCharged.toLocaleString('zh-TW')}`);
    balance(g,recipientId);
    const extraFromVault=amount*9;
    const roll=Math.random();
    let event='normal';
    if(roll<PLAYER_TRANSFER_MIZI_CHANCE) event='mizi_theft';
    else if(
      roll<PLAYER_TRANSFER_MIZI_CHANCE+PLAYER_TRANSFER_EXTRA_ZERO_CHANCE
      &&Number.isSafeInteger(extraFromVault)
      &&casinoVaultBalance(g)>=extraFromVault
    ) event='extra_zero';

    changeBalanceUnlocked(g,senderId,-amount,event==='mizi_theft'?'transfer_mizi_theft':'player_transfer',senderId,event==='mizi_theft'?'玩家轉帳遭迷子盜領':'玩家轉帳本金');
    changeBalanceUnlocked(g,senderId,-fee,'transfer_fee',senderId,`玩家轉帳 2% 手續費（原始金額 ${amount}）`);

    let recipientReceived=0,vaultContribution=0,status='completed';
    if(event==='normal') {
      recipientReceived=amount;
      changeBalanceUnlocked(g,recipientId,recipientReceived,'player_transfer',senderId,'收到玩家轉帳');
    } else if(event==='extra_zero') {
      vaultContribution=extraFromVault;
      recipientReceived=amount+vaultContribution;
      changeCasinoVaultUnlocked(g,-vaultContribution,'transfer_extra_zero',senderId,`轉帳多按一個 0：寶庫補貼 ${vaultContribution}`);
      changeBalanceUnlocked(g,recipientId,recipientReceived,'player_transfer',senderId,'收到多按一個 0 的玩家轉帳');
    } else {
      status='mizi_pending';
    }

    const result=db.prepare(`INSERT INTO player_transfers(
      guild_id,sender_id,recipient_id,amount,fee,recipient_received,extra_from_vault,event,status
    ) VALUES(?,?,?,?,?,?,?,?,?)`).run(g,senderId,recipientId,amount,fee,recipientReceived,vaultContribution,event,status);
    const transferId=Number(result.lastInsertRowid);
    const senderBalance=balance(g,senderId),recipientBalance=balance(g,recipientId),vaultBalance=casinoVaultBalance(g);
    db.exec('COMMIT');
    return {transferId,event,status,amount,fee,totalCharged,recipientReceived,extraFromVault:vaultContribution,senderBalance,recipientBalance,vaultBalance};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function resolveMiziTransfer(g,transferId,senderId,action) {
  if(!['chase','abandon'].includes(action)) throw new Error('無效的迷子事件操作');
  db.exec('BEGIN IMMEDIATE');
  try {
    const transfer=db.prepare('SELECT * FROM player_transfers WHERE id=? AND guild_id=?').get(transferId,g);
    if(!transfer) throw new Error('找不到這筆轉帳事件');
    if(transfer.sender_id!==senderId) throw new Error('只有原轉帳玩家可以處理這筆事件');
    if(transfer.event!=='mizi_theft') throw new Error('這筆轉帳不是迷子事件');
    if(transfer.status!=='mizi_pending') throw new Error('這筆迷子事件已經處理完成');
    let senderRecovered=0,status='abandoned';
    if(action==='chase') {
      senderRecovered=transfer.amount;
      status='recovered';
      changeBalanceUnlocked(g,senderId,senderRecovered,'transfer_mizi_recovery',senderId,'追擊迷子並取回遭盜領的轉帳本金');
    }
    const claimed=db.prepare(`UPDATE player_transfers
      SET status=?,sender_recovered=?,resolved_at=CURRENT_TIMESTAMP
      WHERE id=? AND guild_id=? AND status='mizi_pending'`).run(status,senderRecovered,transferId,g);
    if(claimed.changes!==1) throw new Error('這筆迷子事件已經被處理');
    const senderBalance=balance(g,senderId);
    db.exec('COMMIT');
    return {...transfer,status,senderRecovered,senderBalance};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function miziTransferRow(transferId,senderId,disabled=false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`transfer_mizi_chase:${transferId}:${senderId}`).setLabel('追擊並取回款項').setEmoji('🏃').setStyle(ButtonStyle.Success).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`transfer_mizi_abandon:${transferId}:${senderId}`).setLabel('放棄追擊').setEmoji('🏳️').setStyle(ButtonStyle.Secondary).setDisabled(disabled)
  );
}
function economyFlow(g,sinceModifier) {
  const rows=db.prepare("SELECT kind,delta FROM ledger WHERE guild_id=? AND created_at>=datetime('now',?)").all(g,sinceModifier);
  let minted=0,burned=0;
  const sinks=Object.fromEntries(Object.keys(ECONOMY_SINK_LABELS).map(kind=>[kind,0]));
  for(const row of rows) {
    if(ECONOMY_TRANSFER_KINDS.has(row.kind)) continue;
    if(row.delta>0) minted+=row.delta;
    if(row.delta<0) burned+=Math.abs(row.delta);
    if(row.delta<0&&Object.hasOwn(sinks,row.kind)) sinks[row.kind]+=Math.abs(row.delta);
  }
  const auctionBurned=db.prepare("SELECT COALESCE(SUM(final_price),0) total FROM asset_auctions WHERE guild_id=? AND status='completed' AND settled_at>=unixepoch('now',?)*1000")
    .get(g,sinceModifier).total||0;
  const blackMarketCommission=db.prepare("SELECT COALESCE(SUM(delta),0) total FROM casino_vault_ledger WHERE guild_id=? AND kind='black_market_commission' AND created_at>=datetime('now',?)")
    .get(g,sinceModifier).total||0;
  burned+=auctionBurned+blackMarketCommission;
  sinks.auction_payment=auctionBurned;
  sinks.black_market_commission=blackMarketCommission;
  return {minted,burned,net:minted-burned,sinks};
}
const dayNumber=day=>Math.floor(Date.parse(`${day}T00:00:00Z`)/86400000);
function accrueLoanInterestUnlocked(g,u) {
  const today=taipeiDay();
  db.prepare('INSERT OR IGNORE INTO wallets(guild_id,user_id,balance) VALUES(?,?,?)').run(g,u,STARTING);
  db.prepare('INSERT OR IGNORE INTO bank_accounts(guild_id,user_id,debt,interest_day) VALUES(?,?,0,?)').run(g,u,today);
  const account=db.prepare('SELECT debt,interest_day FROM bank_accounts WHERE guild_id=? AND user_id=?').get(g,u);
  if(!account.interest_day) {
    db.prepare('UPDATE bank_accounts SET interest_day=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(today,g,u);
    return {debt:account.debt,interest:0,days:0};
  }
  const days=Math.max(0,dayNumber(today)-dayNumber(account.interest_day));
  if(days===0) return {debt:account.debt,interest:0,days:0};
  if(account.debt<=0) {
    db.prepare('UPDATE bank_accounts SET interest_day=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(today,g,u);
    return {debt:0,interest:0,days};
  }
  const nextDebt=Math.ceil(account.debt*Math.pow(1+LOAN_DAILY_INTEREST_RATE,days));
  const interest=nextDebt-account.debt;
  db.prepare('UPDATE bank_accounts SET debt=?,interest_day=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(nextDebt,today,g,u);
  const wallet=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,u).balance;
  db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
    .run(g,u,0,wallet,'loan_interest',u,`銀行借款利息（每日 ${(LOAN_DAILY_INTEREST_RATE*100).toFixed(2).replace(/\.00$/,'')}%，累計 ${days} 天）｜負債增加 ${fmt(interest)}`);
  return {debt:nextDebt,interest,days};
}
function debt(g,u) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result=accrueLoanInterestUnlocked(g,u);
    db.exec('COMMIT');
    return result.debt;
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
function loanCreditProfile(g,u,currentDebt=0) {
  const wallet=balance(g,u),netWallet=Math.max(0,wallet-currentDebt);
  const owned=assetsOf(g,u);
  const assetValue=owned.reduce((sum,row)=>sum+(assetCatalog[row.asset_id]?.price||0)*row.quantity,0);
  const earned=db.prepare("SELECT COALESCE(SUM(delta),0) AS total FROM ledger WHERE guild_id=? AND user_id=? AND delta>0 AND kind NOT IN ('loan','admin_adjust','asset_trade','market_sale','stock_sell','wager_return')")
    .get(g,u).total||0;
  const repaid=Math.abs(db.prepare("SELECT COALESCE(SUM(delta),0) AS total FROM ledger WHERE guild_id=? AND user_id=? AND delta<0 AND kind='repayment'")
    .get(g,u).total||0);
  const walletCredit=Math.min(15_000_000,Math.floor(netWallet*0.25));
  const assetCredit=Math.min(60_000_000,Math.floor(assetValue*0.35));
  const activityCredit=Math.min(20_000_000,Math.floor(earned*0.05));
  const repaymentCredit=Math.min(5_000_000,Math.floor(repaid*0.1));
  const limit=Math.min(LOAN_LIMIT,Math.max(LOAN_BASE_LIMIT,LOAN_BASE_LIMIT+walletCredit+assetCredit+activityCredit+repaymentCredit));
  const rating=limit>=LOAN_LIMIT?'皇家尊榮':limit>=50_000_000?'鑽石':limit>=20_000_000?'白金':limit>=5_000_000?'黃金':limit>=1_000_000?'優良':'一般';
  return {limit,rating,walletCredit,assetCredit,activityCredit,repaymentCredit,assetValue,earned,repaid};
}
function bankTransfer(g,u,amount,type) {
  db.exec('BEGIN IMMEDIATE');
  try {
    accrueLoanInterestUnlocked(g,u);
    const wallet=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,u).balance;
    const currentDebt=db.prepare('SELECT debt FROM bank_accounts WHERE guild_id=? AND user_id=?').get(g,u).debt;
    const credit=loanCreditProfile(g,u,currentDebt);
    let nextBalance, nextDebt, delta;
    if(type==='borrow') {
      if(currentDebt+amount>credit.limit) throw new Error(`借款後會超過你的個人核貸額度 ${fmt(credit.limit)}`);
      nextBalance=wallet+amount; nextDebt=currentDebt+amount; delta=amount;
    } else {
      if(amount>currentDebt) throw new Error(`還款不能超過目前負債 ${fmt(currentDebt)}`);
      if(amount>wallet) throw new Error('金庫餘額不足以還款');
      nextBalance=wallet-amount; nextDebt=currentDebt-amount; delta=-amount;
    }
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(nextBalance,g,u);
    db.prepare('UPDATE bank_accounts SET debt=?,interest_day=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(nextDebt,taipeiDay(),g,u);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,u,delta,nextBalance,type==='borrow'?'loan':'repayment',u,type==='borrow'?'銀行借款':'銀行還款');
    const updatedCredit=loanCreditProfile(g,u,nextDebt);
    db.exec('COMMIT');
    return {balance:nextBalance,debt:nextDebt,limit:updatedCredit.limit,rating:updatedCredit.rating};
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
const shopItems={
  water:{name:'💧 礦泉水',price:100,stamina:10},
  tea:{name:'🧋 珍珠奶茶',price:300,stamina:25},
  coffee:{name:'☕ 提神咖啡',price:500,stamina:40},
  bread:{name:'🍞 麵包',price:200,stamina:20},
  bento:{name:'🍱 豪華便當',price:600,stamina:50},
  feast:{name:'🍖 滿漢全席',price:1200,stamina:100},
  cesar:{name:'🥫 西莎',price:150,stamina:15},
  premium_dental_bone:{name:'🦴 高級潔牙骨',price:700,stamina:60},
  fried_tangyuan:{name:'🍡 炸湯圓',price:280,stamina:25},
  traditional_rice_ball:{name:'🍙 傳統飯糰',price:220,stamina:20},
  scallion_pancake:{name:'🫓 蔥抓餅',price:260,stamina:25},
  popcorn_chicken:{name:'🍗 鹹酥雞',price:450,stamina:40},
  chicken_cutlet:{name:'🍖 雞排',price:550,stamina:50},
  buddha_vpn:{name:'🍲 佛跳牆｜God Use VPN',price:8888,stamina:0,fullRestore:true},
  sesame_oil_chicken:{name:'🍗 麻油雞',price:1800,stamina:150},
  zongzi_this_year:{name:'🐉 今年的粽子',price:1100,stamina:100,image:'food/zongzi_meme.jpg'},
  zongzi_last_year:{name:'📦 去年的粽子',price:500,stamina:50,image:'food/zongzi_meme.jpg'},
  zongzi_two_years_ago:{name:'🕸️ 前年的粽子',price:100,stamina:15,image:'food/zongzi_meme.jpg'},
  hao_photo:{name:'📸 Hao 的女僕拍立得',price:2888,stamina:0,maxBonus:20,flavor:'原來你也喜歡這種東西嗎?'}
};
const shopItemEffectLabel=item=>item.fullRestore?'回滿全部體力':item.maxBonus?`當日上限 +${item.maxBonus}`:`+${item.stamina} 體力`;
function shopItemMediaPayload(embed,itemId,item) {
  if(!item.image) return {embeds:[embed]};
  const imageName=`shop_${itemId}${extname(item.image)||'.jpg'}`;
  embed.setImage(`attachment://${imageName}`);
  return {embeds:[embed],files:[new AttachmentBuilder(assetPath(item.image),{name:imageName})]};
}
const assetCatalog={
  studio:{name:'🛏️ 普通小套房',category:'房地產',price:15000,description:'設備齊全、價格親民的入門小套房，適合剛開始累積資產的玩家。',image:'properties/basic_studio.jpg',rarity:'一般'},
  daily_rental_suite:{name:'🔑 24 小時日租套房',category:'房地產',price:1200,description:'舒適、投資人與電競玩家三款套房租金 1,200 金幣；另有 800 金幣的窮鬼日租房可選。使用期限皆為 24 小時，到期後自動失效。',images:['properties/daily_rental_suite.jpg','properties/investor_rental_suite.jpg','properties/gaming_rental_suite.jpg','properties/poor_daily_rental_suite.jpg'],rarity:'限時租用',buff:'stamina',temporaryHours:24,rentalGroup:'daily_suite'},
  poor_daily_rental_suite:{name:'🪙 窮鬼日租房',category:'房地產',price:800,description:'乾淨基本、經濟實惠的簡單住宿；使用期限 24 小時，租用增益為標準日租套房的一半。',image:'properties/poor_daily_rental_suite.jpg',rarity:'平價限時租用',buff:'stamina',buffMultiplier:0.5,temporaryHours:24,rentalGroup:'daily_suite',forSale:false},
  haunted_daily_suite:{name:'👻 猛鬼套房',category:'房地產',price:0,description:'完全免費入住 24 小時，但房內的東西會隨機賦予一項極強增益或嚴重減益；效果會固定到退房，無法重抽。',image:'properties/haunted_suite.jpg',rarity:'詛咒限時租用',temporaryHours:24,rentalGroup:'daily_suite',randomRentalBuffs:['haunted_fortune','haunted_energy','haunted_work','haunted_jackpot','haunted_exhaustion','haunted_poverty','haunted_curse'],forSale:false},
  cute_dog_den:{name:'🐶 萌犬的窩',category:'房地產',price:128000,description:'以柔軟床墊、暖色燈光與皇冠裝飾打造的萌犬專屬小宮殿，讓主人與犬類夥伴都能獲得更充分的休息。',image:'pets/cute_dog_den.jpg',rarity:'史詩',buff:'stamina',buffMultiplier:1.5},
  apartment:{name:'🏢 市中心公寓',category:'房地產',price:50000,description:'適合新手投資人的第一間房。',image:'properties/downtown_apartment.jpg'},
  villa:{name:'🏡 海景別墅',category:'房地產',price:250000,description:'能眺望賭場燈火的豪華別墅。',image:'properties/ocean_view_villa.jpg'},
  jade_bay_serviced_residences:{name:'🌴 翡翠灣服務式公寓',category:'房地產',price:18000000,description:'面向海灣的高級服務式住宅，適合經營長租公寓。每日首輪營運會收取維護與保險費，每週續期營業牌照；可升級至 Lv.10 提升租金。',image:'properties/real-estate/jade-bay-residences.png',rarity:'傳說',propertyBusiness:{type:'residence',label:'長租公寓',baseRevenue:430000,operatingCost:120000,durationMs:90*60*1000,maintenanceRate:0.002,insuranceRate:0.0008,licenseRate:0.0015}},
  obsidian_finance_center:{name:'🏙️ 黑曜金融中心',category:'房地產',price:95000000,description:'雙塔玻璃帷幕與空中連廊組成的企業核心地標，可經營商辦出租。每日首輪營運會收取維護與保險費，每週續期營業牌照；可升級至 Lv.10 提升租金。',image:'properties/real-estate/obsidian-finance-center.png',rarity:'神話',propertyBusiness:{type:'office',label:'商辦出租',baseRevenue:2100000,operatingCost:700000,durationMs:2*60*60*1000,maintenanceRate:0.0025,insuranceRate:0.001,licenseRate:0.002}},
  crown_harbor_grand_hotel:{name:'👑 皇冠港大飯店',category:'房地產',price:320000000,description:'坐擁海港的頂級飯店與宴會地標，可經營高端住宿與會展。每日首輪營運會收取維護與保險費，每週續期營業牌照；可升級至 Lv.10 提升租金。',image:'properties/real-estate/crown-harbor-grand-hotel.png',rarity:'限定',propertyBusiness:{type:'hotel',label:'飯店營運',baseRevenue:7200000,operatingCost:2800000,durationMs:3*60*60*1000,maintenanceRate:0.003,insuranceRate:0.0012,licenseRate:0.0025}},
  casino_suite:{name:'🏨 賭場豪華頂樓公寓',category:'房地產',price:600000,description:'坐擁賭城夜景、豪華臥室、景觀浴室與私人客廳的頂樓尊榮住所。',images:['properties/casino_penthouse_bathroom.jpg','properties/casino_penthouse_bedroom.jpg','properties/casino_penthouse_livingroom.jpg']},
  luxury_palace:{name:'👑 豪華宮殿',category:'房地產',price:8888888,description:'金碧輝煌的頂級私人宮殿，擁有宏偉外觀、奢華寢宮、宴會廳、衣帽間與宮廷庭園，是身分與財富的終極象徵。',image:'properties/luxury_palace.jpg',rarity:'神話'},
  macau_bay_international_airport:{name:'🛫 澳門海灣國際機場',category:'房地產',price:8888888,description:'面向港澳台與鄰近城市的區域航空樞紐。購買後可註冊航空公司，使用自己的客機經營區域及東亞航線。',image:'properties/airports/macau_bay_international_airport.png',rarity:'傳說',unique:true,airportTier:1,airlineMultiplier:1},
  pearl_delta_international_airport:{name:'🌉 珠江都會國際機場',category:'房地產',price:18888888,description:'具備大型維修棚與長程航廈的都會國際機場。可經營區域、東亞與跨洲航線，營收加成 20%。',image:'properties/airports/pearl_delta_international_airport.png',rarity:'神話',unique:true,airportTier:2,airlineMultiplier:1.2},
  imperial_global_aviation_city:{name:'👑 帝國環球航空城',category:'房地產',price:38888888,description:'私人頭等航廈、貨運中心與雙跑道一應俱全的頂級航空城。開放全部航線，營收加成 45%。',image:'properties/airports/imperial_global_aviation_city.png',rarity:'限定',unique:true,airportTier:3,airlineMultiplier:1.45},
  fuji_sakura_international_airport:{name:'🌸 富士櫻花國際空港',category:'房地產',price:12888888,description:'以富士山、櫻花航廈與高速鐵路聞名的日本精密營運機場。可經營區域、東亞及跨洲航線，營收加成 15%。',image:'properties/airports/fuji_sakura_international_airport.png',rarity:'神話',unique:true,airportTier:2,airlineMultiplier:1.15},
  liberty_star_international_airport:{name:'🗽 自由之星國際機場',category:'房地產',price:22888888,description:'連接都會、州際公路與洲際航網的美國超大型航空樞紐。可經營區域、東亞及跨洲航線，營收加成 32%。',image:'properties/airports/liberty_star_international_airport.png',rarity:'神話',unique:true,airportTier:2,airlineMultiplier:1.32},
  coral_coast_international_airport:{name:'🪸 珊瑚海岸國際機場',category:'房地產',price:16888888,description:'坐落澳洲珊瑚海岸，採用太陽能波浪航廈的濱海機場。可經營區域、東亞及跨洲航線，營收加成 22%。',image:'properties/airports/coral_coast_international_airport.png',rarity:'傳說',unique:true,airportTier:2,airlineMultiplier:1.22},
  emerald_tropics_international_airport:{name:'🌴 翡翠熱帶國際機場',category:'房地產',price:13888888,description:'融合雨林花園、季風水景與熱帶航廈的東南亞門戶。可經營區域、東亞及跨洲航線，營收加成 18%。',image:'properties/airports/emerald_tropics_international_airport.png',rarity:'傳說',unique:true,airportTier:2,airlineMultiplier:1.18},
  skyreach_summit_international_airport:{name:'🏔️ 天穹雪峰國際機場',category:'房地產',price:28888888,description:'建於雪山高原、擁有加熱跑道與山體航廈的極限航空基地。開放全部航線，營收加成 38%。',image:'properties/airports/skyreach_summit_international_airport.png',rarity:'限定',unique:true,airportTier:3,airlineMultiplier:1.38},
  sunrise_harbor_international_airport:{name:'🌅 晨曦海港國際機場',category:'房地產',price:2888888,description:'面向新手航空公司的親民濱海機場，設有單跑道與精簡航廈。可經營區域及東亞航線，航線營收為標準值的 90%。',image:'properties/airports/sunrise_harbor_international_airport.png',rarity:'史詩',unique:true,airportTier:1,airlineMultiplier:0.9},
  aurora_fjord_international_airport:{name:'🌌 極光峽灣國際機場',category:'房地產',price:20888888,description:'坐落北歐峽灣、以極光航廈與冰雪營運聞名的國際樞紐。可經營區域、東亞及跨洲航線，營收加成 28%。',image:'properties/airports/aurora_fjord_international_airport.png',rarity:'神話',unique:true,airportTier:2,airlineMultiplier:1.28},
  golden_dunes_international_airport:{name:'☀️ 黃金沙海國際機場',category:'房地產',price:32888888,description:'結合沙丘航廈、太陽能機坪與洲際貨運中心的沙漠航空樞紐。開放全部航線，營收加成 42%。',image:'properties/airports/golden_dunes_international_airport.png',rarity:'限定',unique:true,airportTier:3,airlineMultiplier:1.42},
  neon_lotus_metropolitan_airport:{name:'🪷 霓虹蓮都國際機場',category:'房地產',price:6888888,description:'矗立海灣霓虹都會的蓮花型未來航廈，適合剛起步的航空公司。可經營入門與短途航線，營收加成 5%。',image:'properties/airports/neon_lotus_metropolitan_airport.jpg',rarity:'傳說',unique:true,airportTier:1,airlineMultiplier:1.05},
  alpine_crystal_international_airport:{name:'🏔️ 阿爾卑斯水晶國際機場',category:'房地產',price:15888888,description:'座落雪峰、冰河湖與山谷鐵路之間的水晶航廈。可經營短途及跨洲航線，營收加成 20%。',image:'properties/airports/alpine_crystal_international_airport.jpg',rarity:'傳說',unique:true,airportTier:2,airlineMultiplier:1.2},
  amazon_canopy_international_airport:{name:'🌿 亞馬遜樹冠國際機場',category:'房地產',price:17888888,description:'以綠屋頂、太陽能機坪與架高航廈守護雨林的永續航空門戶。可經營短途及跨洲航線，營收加成 24%。',image:'properties/airports/amazon_canopy_international_airport.jpg',rarity:'神話',unique:true,airportTier:2,airlineMultiplier:1.24},
  aegean_sapphire_international_airport:{name:'💎 愛琴海藍寶石國際機場',category:'房地產',price:22888888,description:'坐擁藍寶石海灣、白崖與度假島鏈的地中海航空樞紐。可經營短途及跨洲航線，營收加成 30%。',image:'properties/airports/aegean_sapphire_international_airport.jpg',rarity:'神話',unique:true,airportTier:2,airlineMultiplier:1.3},
  obsidian_aurora_intercontinental_airport:{name:'🌋 黑曜極光洲際機場',category:'房地產',price:35888888,description:'建於北境火山半島，擁有黑曜航廈、三跑道與寬體機坪的頂級樞紐。開放全部航線，營收加成 44%。',image:'properties/airports/obsidian_aurora_intercontinental_airport.jpg',rarity:'限定',unique:true,airportTier:3,airlineMultiplier:1.44},
  grand_bay_high_speed_rail_terminal:{name:'🚄 金灣中央火車站',category:'房地產',price:6888888,description:'串聯都會通勤、城際商務與夜間特快的高鐵樞紐。購買後可支付手續費註冊交通公司行號，鐵路營收加成 10%。',image:'properties/stations/grand_bay_high_speed_rail_terminal.png',rarity:'傳說',unique:true,transportType:'rail',transportMultiplier:1.1},
  lotus_metropolitan_coach_terminal:{name:'🚌 蓮都國際客運站',category:'房地產',price:3888888,description:'擁有多層候車大廳與城際月台的豪華客運轉運中心。購買後可註冊交通公司行號，經營通勤、城際與觀光客運。',image:'properties/stations/lotus_metropolitan_coach_terminal.png',rarity:'史詩',unique:true,transportType:'coach',transportMultiplier:0.95},
  harbor_crown_freight_terminal:{name:'🚛 皇冠港物流貨運站',category:'房地產',price:9888888,description:'整合鐵路貨場、卡車月台、智慧倉儲與貨櫃調度的物流基地。購買後可註冊交通公司行號，貨運營收加成 25%。',image:'properties/stations/harbor_crown_freight_terminal.png',rarity:'神話',unique:true,transportType:'freight',transportMultiplier:1.25},
  coral_bay_marina:{name:'🛟 珊瑚灣遊艇碼頭',category:'碼頭',price:6888888,description:'面向珊瑚海灣的精品遊艇碼頭，附帶 2 個船位。購買後可註冊船運公司，適合從海島巡航與渡輪航線起步。',image:'properties/docks/coral_bay_marina.png',rarity:'史詩',unique:true,transportType:'shipping',transportMultiplier:1.05,shippingBerths:2},
  ocean_crown_maritime_port:{name:'⚓ 海皇冠國際港',category:'碼頭',price:14888888,description:'深水泊位、郵輪碼頭與智慧貨櫃港整合的海上樞紐，附帶 4 個船位。購買後可獨立註冊船運公司，使用自有船舶經營海島巡航、海峽渡輪與遠洋航程；船運營收加成 18%。',image:'properties/docks/ocean_crown_maritime_port.png',rarity:'神話',unique:true,transportType:'shipping',transportMultiplier:1.18,shippingBerths:4},
  blacktide_deepwater_terminal:{name:'🌊 黑潮深水貨櫃碼頭',category:'碼頭',price:32888888,description:'可停泊大型郵輪與深海載具的旗艦深水港，附帶 8 個船位；高階船運公司的終極海上基地。',image:'properties/docks/blacktide_deepwater_terminal.png',rarity:'限定',unique:true,transportType:'shipping',transportMultiplier:1.35,shippingBerths:8},
  shipping_berth_expansion:{name:'⚓ 船位擴建權',category:'碼頭',price:650000,description:'為已持有的碼頭新增 1 個永久船位，用於停泊並購入更多船舶。每位玩家最多可擴建 16 個船位。',rarity:'稀有',shippingBerthExpansion:1,maxOwned:16},
  truck_copper_canyon_hauler:{name:'🟠 銅峽谷重載卡車',category:'卡車',price:120000,description:'為沙漠長途貨運打造的耐用重卡；開始物流任務時，貨運營收 +3%。',image:'trucks/copper_canyon_hauler.png',rarity:'一般',buff:'freight',truckRevenueBonus:0.03},
  truck_azure_tide_refrigerated:{name:'🔵 藍潮冷鏈卡車',category:'卡車',price:180000,description:'穩定維持低溫的海港冷鏈車組；開始物流任務時，貨運營收 +4%。',image:'trucks/azure_tide_refrigerated.png',rarity:'一般',buff:'freight',truckRevenueBonus:0.04},
  truck_emerald_city_delivery:{name:'🟢 翡翠城市配送車',category:'卡車',price:260000,description:'靈活穿梭都會末端配送的電動貨車；開始物流任務時，貨運營收 +5%。',image:'trucks/emerald_city_delivery.png',rarity:'一般',buff:'freight',truckRevenueBonus:0.05},
  truck_royal_crown_logistics:{name:'🟣 皇家皇冠物流車',category:'卡車',price:400000,description:'以高級車隊規格打造的長程物流車；開始物流任務時，貨運營收 +6%。',image:'trucks/royal_crown_logistics.png',rarity:'一般',buff:'freight',truckRevenueBonus:0.06},
  truck_crimson_mountain_climber:{name:'🔴 赤紅山岳攀登者',category:'卡車',price:620000,description:'可征服雪山與陡坡的六輪越野貨卡；開始物流任務時，貨運營收 +8%。',image:'trucks/crimson_mountain_climber.png',rarity:'稀有',buff:'freight',truckRevenueBonus:0.08},
  truck_sapphire_coastal_freighter:{name:'💙 藍寶石海岸貨運車',category:'卡車',price:900000,description:'沿海高速路線使用的流線型貨櫃車；開始物流任務時，貨運營收 +10%。',image:'trucks/sapphire_coastal_freighter.png',rarity:'稀有',buff:'freight',truckRevenueBonus:0.10},
  truck_golden_sun_bulkmaster:{name:'🟡 金陽散裝巨獸',category:'卡車',price:1300000,description:'礦區與大型工程的高容量自卸車；開始物流任務時，貨運營收 +12%。',image:'trucks/golden_sun_bulkmaster.png',rarity:'稀有',buff:'freight',truckRevenueBonus:0.12},
  truck_midnight_stealth_carrier:{name:'⚫ 午夜潛行運輸車',category:'卡車',price:1800000,description:'低調快速的夜間封閉式貨運車；開始物流任務時，貨運營收 +15%。',image:'trucks/midnight_stealth_carrier.png',rarity:'史詩',buff:'freight',truckRevenueBonus:0.15},
  truck_jade_river_tanker:{name:'🟩 翡翠河流槽車',category:'卡車',price:2400000,description:'為液體貨物設計的高安全性槽車；開始物流任務時，貨運營收 +18%。',image:'trucks/jade_river_tanker.png',rarity:'史詩',buff:'freight',truckRevenueBonus:0.18},
  truck_silver_frost_express:{name:'❄️ 銀霜冷凍快運',category:'卡車',price:3200000,description:'在極寒環境仍能維持準時交付的冷凍快運車；開始物流任務時，貨運營收 +21%。',image:'trucks/silver_frost_express.png',rarity:'史詩',buff:'freight',truckRevenueBonus:0.21},
  truck_neon_lotus_cityrunner:{name:'🌸 霓虹蓮都城配車',category:'卡車',price:4200000,description:'以智慧路網與模組貨箱提升都會周轉效率；開始物流任務時，貨運營收 +24%。',image:'trucks/neon_lotus_cityrunner.png',rarity:'史詩',buff:'freight',truckRevenueBonus:0.24},
  truck_ironwood_heavy_lifter:{name:'🌲 鐵木重型吊運車',category:'卡車',price:5800000,description:'可承擔大型機械與超重貨物的強化平板車；開始物流任務時，貨運營收 +28%。',image:'trucks/ironwood_heavy_lifter.png',rarity:'傳說',buff:'freight',truckRevenueBonus:0.28},
  truck_coral_reef_logistics:{name:'🪸 珊瑚礁物流車',category:'卡車',price:7800000,description:'服務熱帶港口與島鏈供應線的精品貨運車；開始物流任務時，貨運營收 +32%。',image:'trucks/coral_reef_logistics.png',rarity:'傳說',buff:'freight',truckRevenueBonus:0.32},
  truck_violet_comet_courier:{name:'☄️ 紫彗星高速快遞車',category:'卡車',price:10000000,description:'專攻高時效高價包裹的高速快遞車；開始物流任務時，貨運營收 +36%。',image:'trucks/violet_comet_courier.png',rarity:'傳說',buff:'freight',truckRevenueBonus:0.36},
  truck_emberforge_armored:{name:'🔥 餘燼鍛造護運車',category:'卡車',price:13000000,description:'配備強化車體與安全貨艙的高價值護運車；開始物流任務時，貨運營收 +40%。',image:'trucks/emberforge_armored.png',rarity:'傳說',buff:'freight',truckRevenueBonus:0.40},
  truck_aurora_polar_freighter:{name:'🌌 極光極地貨運車',category:'卡車',price:17000000,description:'以極地航線與冰原補給為專長的旗艦貨車；開始物流任務時，貨運營收 +45%。',image:'trucks/aurora_polar_freighter.png',rarity:'神話',buff:'freight',truckRevenueBonus:0.45},
  truck_harbor_blue_containerliner:{name:'⚓ 港藍智慧貨櫃車',category:'卡車',price:22000000,description:'可快速切換多種貨櫃模組的港區旗艦車隊；開始物流任務時，貨運營收 +50%。',image:'trucks/harbor_blue_containerliner.png',rarity:'神話',buff:'freight',truckRevenueBonus:0.50},
  truck_sunset_peach_foodliner:{name:'🍑 暮霞鮮食專送車',category:'卡車',price:28000000,description:'為高級餐飲與鮮食供應鏈打造的精品冷鏈車；開始物流任務時，貨運營收 +55%。',image:'trucks/sunset_peach_foodliner.png',rarity:'神話',buff:'freight',truckRevenueBonus:0.55},
  truck_obsidian_titan_transporter:{name:'🖤 黑曜泰坦運輸車',category:'卡車',price:36000000,description:'多軸重型運輸平台，專門承攬超大型跨境物流；開始物流任務時，貨運營收 +60%。',image:'trucks/obsidian_titan_transporter.png',rarity:'限定',buff:'freight',truckRevenueBonus:0.60},
  truck_starlight_silver_longhaul:{name:'✨ 星光銀河長運車',category:'卡車',price:48000000,description:'自動駕駛與超長程貨艙兼備的終極物流車；開始物流任務時，貨運營收 +65%。',image:'trucks/starlight_silver_longhaul.png',rarity:'限定',buff:'freight',truckRevenueBonus:0.65},
  truck_bage_blackgold_rival:{name:'🐦‍⬛ BAGE 黑金猛禽卡車',category:'卡車',price:56000000,description:'BAGE 特別版黑金猛禽卡車，以黑金車體、漫畫猛禽塗裝與強悍貨箱打造的旗艦貨運車；開始物流任務時，貨運營收 +70%。',image:'trucks/bage_blackgold_rival.png',rarity:'限定',buff:'freight',truckRevenueBonus:0.70,forSale:true},
  train_starter_service_commuter:{name:'🚃 銀灣基礎通勤列車',category:'列車',price:0,description:'伺服器配給火車站業主的可靠入門電聯車，可執行所有鐵路路線；不占列車車庫格數，也不能交易或刊登。',image:'trains/starter_service_commuter.png',rarity:'配給',buff:'transport',trainRevenueBonus:0,forSale:false,systemGranted:true,nonTransferable:true},
  train_city_glow_commuter:{name:'🚈 城市微光電聯車',category:'列車',price:60000,description:'可靠的都會入門電聯車，繁忙尖峰也能穩定周轉。列車盲盒限定收藏。',image:'trains/city_glow_commuter.png',rarity:'一般',buff:'transport',trainRevenueBonus:0.03,forSale:false,trainBlindBox:true},
  train_bay_breeze_commuter:{name:'🌊 海灣通勤號',category:'列車',price:80000,description:'沿著海灣高架線穿梭的清爽通勤列車。列車盲盒限定收藏。',image:'trains/bay_breeze_commuter.png',rarity:'一般',buff:'transport',trainRevenueBonus:0.04,forSale:false,trainBlindBox:true},
  train_greenfield_diesel:{name:'🌿 綠野柴油列車',category:'列車',price:100000,description:'適合鄉野支線的耐用柴油列車，維護簡單又可靠。列車盲盒限定收藏。',image:'trains/greenfield_diesel.png',rarity:'一般',buff:'transport',trainRevenueBonus:0.05,forSale:false,trainBlindBox:true},
  train_harbor_regional_express:{name:'⚓ 港都區間快車',category:'列車',price:130000,description:'服務港區與市中心的高運量區間快車。列車盲盒限定收藏。',image:'trains/harbor_regional_express.png',rarity:'一般',buff:'transport',trainRevenueBonus:0.06,forSale:false,trainBlindBox:true},
  train_crimson_mist_mountain:{name:'🍁 赤霧山岳特急',category:'列車',price:220000,description:'專為陡坡與連續彎道打造的山岳特急。列車盲盒限定收藏。',image:'trains/crimson_mist_mountain.png',rarity:'稀有',buff:'transport',trainRevenueBonus:0.08,forSale:false,trainBlindBox:true},
  train_blue_tide_double_decker:{name:'🌐 藍潮雙層城際列車',category:'列車',price:300000,description:'雙層車廂帶來優秀載客量，適合繁忙城際路線。列車盲盒限定收藏。',image:'trains/blue_tide_double_decker.png',rarity:'稀有',buff:'transport',trainRevenueBonus:0.10,forSale:false,trainBlindBox:true},
  train_golden_bay_business:{name:'✨ 金灣商務動車',category:'列車',price:420000,description:'以高價商務服務提升班次收益的豪華動車。列車盲盒限定收藏。',image:'trains/golden_bay_business.png',rarity:'稀有',buff:'transport',trainRevenueBonus:0.12,forSale:false,trainBlindBox:true},
  train_sakura_snow_sightseeing:{name:'🌸 櫻雪觀光特急',category:'列車',price:650000,description:'全景車窗串聯櫻花與雪山景致的觀光名車。列車盲盒限定收藏。',image:'trains/sakura_snow_sightseeing.png',rarity:'史詩',buff:'transport',trainRevenueBonus:0.15,forSale:false,trainBlindBox:true},
  train_obsidian_night_sleeper:{name:'🌙 黑曜夜行寢台',category:'列車',price:900000,description:'提供長程高級寢台服務的黑曜夜行列車。列車盲盒限定收藏。',image:'trains/obsidian_night_sleeper.png',rarity:'史詩',buff:'transport',trainRevenueBonus:0.18,forSale:false,trainBlindBox:true},
  train_skyreach_maglev:{name:'☁️ 天穹磁浮列車',category:'列車',price:1300000,description:'穿梭雲端都會的高速磁浮列車，速度與運量兼備。列車盲盒限定收藏。',image:'trains/skyreach_maglev.png',rarity:'史詩',buff:'transport',trainRevenueBonus:0.22,forSale:false,trainBlindBox:true},
  train_imperial_crown_high_speed:{name:'👑 帝國皇冠高速列車',category:'列車',price:2200000,description:'以皇家規格打造的頂級高速列車，能大幅提高鐵路營收。列車盲盒限定收藏。',image:'trains/imperial_crown_high_speed.png',rarity:'傳說',buff:'transport',trainRevenueBonus:0.30,forSale:false,trainBlindBox:true},
  train_orbital_aurora_superconducting:{name:'🌌 星環極光超導列車',category:'列車',price:3800000,description:'在極光下運行的超導夢幻列車，是列車盲盒最稀有的終極收藏。',image:'trains/orbital_aurora_superconducting.png',rarity:'傳說',buff:'transport',trainRevenueBonus:0.45,forSale:false,trainBlindBox:true},
  train_silverwing_metropolitan_express:{name:'🚆 銀翼都會特快',category:'列車',price:180000,description:'銀藍塗裝的高效率都會電聯車，適合剛成立的鐵路公司；每輛占用 1 格列車車庫。',image:'trains/silverwing_metropolitan_express.png',rarity:'一般',buff:'transport',trainRevenueBonus:0.05},
  train_coral_coast_panorama:{name:'🌅 珊瑚海岸觀光列車',category:'列車',price:420000,description:'以全景玻璃車廂串聯海岸景點的豪華觀光列車；每輛占用 1 格列車車庫。',image:'trains/coral_coast_panorama.png',rarity:'稀有',buff:'transport',trainRevenueBonus:0.09},
  train_emerald_titan_freight:{name:'🟢 翡翠泰坦重載列車',category:'列車',price:850000,description:'強大電力機車與長編組貨櫃車隊，能穩定提升鐵路事業收益；每輛占用 1 格列車車庫。',image:'trains/emerald_titan_freight.png',rarity:'史詩',buff:'transport',trainRevenueBonus:0.14},
  train_royal_blue_diamond_sleeper:{name:'💎 皇家藍鑽寢台特快',category:'列車',price:1800000,description:'配置高級套房與夜間服務的皇家寢台列車，鎖定高價長途市場；每輛占用 1 格列車車庫。',image:'trains/royal_blue_diamond_sleeper.png',rarity:'史詩',buff:'transport',trainRevenueBonus:0.22},
  train_crimson_phoenix_high_speed:{name:'🔥 赤金鳳凰高速列車',category:'列車',price:3600000,description:'赤金流線車體與旗艦高速性能兼備的商城頂級列車；每輛占用 1 格列車車庫。',image:'trains/crimson_phoenix_high_speed.png',rarity:'傳說',buff:'transport',trainRevenueBonus:0.32},
  yacht:{name:'🛥️ 私人遊艇',category:'郵輪',price:350000,description:'小型私人海上娛樂空間；配置至船運事業時營收 +5%。',shipRevenueBonus:0.05},
  cruise:{name:'🛳️ 豪華郵輪｜Ocean Majesty',category:'郵輪',price:1200000,description:'燈火璀璨的海上宮殿，設有泳池、宴會廳、劇院與直升機坪，整晚派對能為賭場之夜帶來好運；配置至船運事業時營收 +10%。',image:'ships/luxury_cruise.jpg',rarity:'傳說',buff:'casino',shipRevenueBonus:0.10},
  going_merry:{name:'☠️ 梅莉號 Going Merry',category:'郵輪',price:3500000,description:'承載冒險、友情與無數回憶的傳奇海賊船；羊首船艏會在最危急的時刻帶領船員突破封鎖。配置至船運事業時營收 +16%。',image:'ships/going_merry.jpg',rarity:'限定',buff:'getaway',buffMultiplier:3,shipRevenueBonus:0.16},
  luxury_submarine:{name:'🌊 豪華潛水艇｜SeaBreeze',category:'郵輪',price:4800000,description:'配備全景觀景艙、私人套房、深海餐廳與尖端聲納系統的水下行宮，提供遠離喧囂的頂級休息環境。配置至船運事業時營收 +22%。',image:'ships/luxury_submarine.jpg',rarity:'神話',buff:'stamina',buffMultiplier:2.5,shipRevenueBonus:0.22},
  ghost_pirate_ship:{name:'🏴‍☠️ 海盜幽靈船',category:'郵輪',price:2500000,description:'自迷霧中現身的詛咒海盜船，幽綠鬼火照亮破舊船帆；購買後會隨機獲得一項永久資產增益。配置至船運事業時營收 +28%。',image:'ships/ghost_pirate_ship.jpg',rarity:'傳說',shipRevenueBonus:0.28},
  ship_azure_catamaran:{name:'💠 藍晶雙體遊艇',category:'郵輪',price:900000,description:'以雙船體提供穩定高速的精品遊艇，適合海島巡航與短程貴賓接駁；船運營收 +8%。',image:'ships/shipping-fleet/shop_azure_catamaran.png',rarity:'稀有',buff:'transport',shipRevenueBonus:0.08},
  ship_coral_ferry:{name:'🪸 珊瑚海峽快渡',category:'郵輪',price:1700000,description:'為商務旅客打造的高速雙體渡輪，能有效提高海峽航線周轉；船運營收 +12%。',image:'ships/shipping-fleet/shop_coral_ferry.png',rarity:'史詩',buff:'transport',shipRevenueBonus:0.12},
  ship_jade_expedition:{name:'🧭 翡翠群島遠征船',category:'郵輪',price:3400000,description:'配有玻璃觀景艙與海圖中心的探索船，專精中長程島鏈航程；船運營收 +18%。',image:'ships/shipping-fleet/shop_jade_expedition.png',rarity:'史詩',buff:'transport',shipRevenueBonus:0.18},
  ship_golden_riverbarge:{name:'🏮 金河夜宴遊輪',category:'郵輪',price:6800000,description:'結合高級餐飲與夜景娛樂的河海兩用遊輪，高價客群穩定；船運營收 +25%。',image:'ships/shipping-fleet/shop_golden_riverbarge.png',rarity:'神話',buff:'transport',shipRevenueBonus:0.25},
  ship_obsidian_icebreaker:{name:'❄️ 黑曜極境破冰艦',category:'郵輪',price:14000000,description:'可穿越冰域的旗艦探險破冰船，承接極地高價航程；船運營收 +34%。',image:'ships/shipping-fleet/shop_obsidian_icebreaker.png',rarity:'傳說',buff:'transport',shipRevenueBonus:0.34},
  ship_box_seaglass_skiff:{name:'🫧 海玻璃觀光艇',category:'郵輪',price:650000,description:'明亮輕巧的玻璃頂觀光艇，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_seaglass_skiff.png',rarity:'一般',buff:'transport',shipRevenueBonus:0.06,forSale:false,shipBlindBox:true},
  ship_box_sunset_hydrofoil:{name:'🌅 暮霞飛翼快艇',category:'郵輪',price:900000,description:'掠過海面的高速水翼渡輪，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_sunset_hydrofoil.png',rarity:'一般',buff:'transport',shipRevenueBonus:0.08,forSale:false,shipBlindBox:true},
  ship_box_moonlit_junk:{name:'🌙 月影琉璃帆船',category:'郵輪',price:1300000,description:'以現代工藝重塑的夜航帆船，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_moonlit_junk.png',rarity:'稀有',buff:'transport',shipRevenueBonus:0.11,forSale:false,shipBlindBox:true},
  ship_box_amber_diver:{name:'🔱 琥珀深潛觀測艇',category:'郵輪',price:1800000,description:'可深入珊瑚斷崖的豪華觀測潛艇，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_amber_diver.png',rarity:'稀有',buff:'transport',shipRevenueBonus:0.14,forSale:false,shipBlindBox:true},
  ship_box_neon_tide_runner:{name:'💜 霓潮電光快艇',category:'郵輪',price:2500000,description:'都會夜港的高速電動旗艦，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_neon_tide_runner.png',rarity:'稀有',buff:'transport',shipRevenueBonus:0.17,forSale:false,shipBlindBox:true},
  ship_box_royal_paddle:{name:'👑 皇家星河輪',category:'郵輪',price:3800000,description:'金紫華麗船艙與河港宴會服務兼備，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_royal_paddle.png',rarity:'史詩',buff:'transport',shipRevenueBonus:0.21,forSale:false,shipBlindBox:true},
  ship_box_coral_glass_yacht:{name:'🌸 珊瑚天幕遊艇',category:'郵輪',price:5400000,description:'全景玻璃觀景廳映照海岸晨光，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_coral_glass_yacht.png',rarity:'史詩',buff:'transport',shipRevenueBonus:0.25,forSale:false,shipBlindBox:true},
  ship_box_aurora_trawler:{name:'🌌 極光獵浪遠航船',category:'郵輪',price:7600000,description:'為北境惡海打造的高端探索船，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_aurora_trawler.png',rarity:'史詩',buff:'transport',shipRevenueBonus:0.30,forSale:false,shipBlindBox:true},
  ship_box_crimson_phoenix_cruise:{name:'🔥 赤金鳳凰巡弋艦',category:'郵輪',price:11000000,description:'火山島鏈上的傳說級高級郵輪，是船運盲盒限定收藏。',image:'ships/shipping-fleet/box_crimson_phoenix_cruise.png',rarity:'傳說',buff:'transport',shipRevenueBonus:0.37,forSale:false,shipBlindBox:true},
  ship_box_starlight_leviathan:{name:'✨ 星瀚巨鯨超級遊艇',category:'郵輪',price:18000000,description:'星河塗裝與遠洋頂層套房兼備的終極船運收藏。',image:'ships/shipping-fleet/box_starlight_leviathan.png',rarity:'傳說',buff:'transport',shipRevenueBonus:0.48,forSale:false,shipBlindBox:true},
  pom_stroller:{name:'🐕 猛博美豪華推車',category:'收藏品',price:48000,description:'替猛博美準備的全天候豪華推車，柔軟座艙與遮雨棚能讓主人獲得更充分的休息。',image:'vehicles/pom_stroller.jpg',rarity:'稀有',buff:'stamina'},
  weapon_pistol:{name:'🔫 制式手槍',category:'武器',price:15000,description:'可靠的入門防衛武器，搶劫火力：劫匪 +1／警方 +1。每次行動消耗制式手槍彈藥箱 ×1。',rarity:'一般',buff:'combat',unique:true,combatItem:true},
  weapon_glock17:{name:'🔫 Glock 17',category:'武器',price:28000,description:'17+1 發、可靠且容易操控的 9×19mm 半自動手槍，搶劫火力：劫匪 +2／警方 +2。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/handguns/glock17.png',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_sig_p226:{name:'🔫 SIG Sauer P226',category:'武器',price:36000,description:'15+1 發的精準 9×19mm 半自動手槍，適合警方與專業行動，搶劫火力：劫匪 +2／警方 +3。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/handguns/sig_p226.png',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_hk_usp:{name:'🔫 H&K USP',category:'武器',price:42000,description:'12+1 發的 .45 ACP 半自動手槍，兼具可靠度與制止力，搶劫火力：劫匪 +3／警方 +3。每次行動消耗 .45 ACP 彈藥箱 ×1。',image:'weapons/handguns/hk_usp.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_colt_1911:{name:'🔫 Colt 1911',category:'武器',price:38000,description:'7+1 發的經典 .45 ACP 半自動手槍，單發威力強勁，搶劫火力：劫匪 +3／警方 +2。每次行動消耗 .45 ACP 彈藥箱 ×1。',image:'weapons/handguns/colt_1911.png',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_fn_five_seven:{name:'🔫 FN Five-seveN',category:'武器',price:52000,description:'20+1 發的 5.7×28mm 半自動手槍，彈容量高且穿透表現優秀，搶劫火力：劫匪 +3／警方 +3。每次行動消耗 5.7×28mm 彈藥箱 ×1。',image:'weapons/handguns/fn_five_seven.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_desert_eagle_50ae:{name:'🦅 Desert Eagle .50 AE',category:'武器',price:75000,description:'7+1 發的 .50 AE 大口徑半自動手槍，擁有手槍中頂尖的爆發威力，搶劫火力：劫匪 +4／警方 +3。每次行動消耗 .50 AE 彈藥箱 ×1。',image:'weapons/handguns/desert_eagle_50ae.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_beretta_92fs:{name:'🔫 Beretta 92FS',category:'武器',price:35000,description:'15+1 發的 9×19mm 半自動手槍，平衡、耐用且適合長時間勤務，搶劫火力：劫匪 +2／警方 +3。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/handguns/beretta_92fs.png',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_cz75:{name:'🔫 CZ 75',category:'武器',price:33000,description:'16+1 發的 9×19mm 全鋼製半自動手槍，射擊穩定且精度優秀，搶劫火力：劫匪 +2／警方 +2。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/handguns/cz75.png',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_walther_p99:{name:'🔫 Walther P99',category:'武器',price:34000,description:'15+1 發的 9×19mm 現代半自動手槍，輕巧靈活並適合快速反應，搶劫火力：劫匪 +2／警方 +3。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/handguns/walther_p99.png',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_m9a3:{name:'🔫 M9A3',category:'武器',price:48000,description:'17+1 發的 9×19mm 戰術半自動手槍，改良握把與導軌提供良好操控，搶劫火力：劫匪 +3／警方 +3。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/handguns/m9a3.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_golden_desert_eagle_50ae:{name:'🏆 黃金 Desert Eagle .50 AE',category:'武器',price:188888,description:'黃金雕花的 .50 AE 大口徑收藏手槍，擁有驚人的近距離爆發力，搶劫火力：劫匪 +5／警方 +4。每次行動消耗 .50 AE 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_desert_eagle_50ae.png',rarity:'傳說黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_glock17:{name:'🏆 黃金 Glock 17',category:'武器',price:88888,description:'可靠耐用的 Glock 17 黃金限定版，是黃金手槍系列的入門收藏，搶劫火力：劫匪 +3／警方 +3。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_glock17.png',rarity:'史詩黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_sig_p226:{name:'🏆 黃金 SIG Sauer P226',category:'武器',price:108888,description:'精準可靠的 P226 黃金限定版，特別適合專業行動與警方配裝，搶劫火力：劫匪 +3／警方 +4。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_sig_p226.png',rarity:'史詩黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_hk_usp:{name:'🏆 黃金 H&K USP',category:'武器',price:128888,description:'以黃金塗裝強化收藏價值的 .45 ACP USP，兼具威力與可靠度，搶劫火力：劫匪 +4／警方 +4。每次行動消耗 .45 ACP 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_hk_usp.png',rarity:'傳說黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_fn_five_seven:{name:'🏆 黃金 FN Five-seveN',category:'武器',price:148888,description:'20+1 發的黃金 Five-seveN，彈容量與穿透表現同樣亮眼，搶劫火力：劫匪 +4／警方 +4。每次行動消耗 5.7×28mm 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_fn_five_seven.png',rarity:'傳說黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_colt_1911:{name:'🏆 黃金 Colt 1911',category:'武器',price:118888,description:'經典 Colt 1911 的黃金雕花版本，單發制止力強且極具收藏價值，搶劫火力：劫匪 +4／警方 +3。每次行動消耗 .45 ACP 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_colt_1911.png',rarity:'史詩黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_beretta_92fs:{name:'🏆 黃金 Beretta 92FS',category:'武器',price:98888,description:'華麗雕花的黃金 Beretta 92FS，保持均衡操控與勤務可靠度，搶劫火力：劫匪 +3／警方 +4。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_beretta_92fs.png',rarity:'史詩黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_cz75:{name:'🏆 黃金 CZ 75',category:'武器',price:93888,description:'全鋼槍身配上黃金塗裝的 CZ 75，穩定精準且適合收藏，搶劫火力：劫匪 +3／警方 +3。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_cz75.png',rarity:'史詩黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_walther_p99:{name:'🏆 黃金 Walther P99',category:'武器',price:103888,description:'現代化 P99 的黃金限定版，反應迅速並適合近距離行動，搶劫火力：劫匪 +3／警方 +4。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_walther_p99.png',rarity:'史詩黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_p08_luger:{name:'🏆 黃金 P08 Luger',category:'武器',price:168888,description:'稀有 P08 Luger 的黃金雕刻收藏版，獨特外型與歷史價值使其極為珍貴，搶劫火力：劫匪 +4／警方 +4。每次行動消耗 9×19mm 彈藥箱 ×1。',image:'weapons/golden_handguns/golden_p08_luger.png',rarity:'傳說黃金',buff:'combat',unique:true,combatItem:true},
  weapon_smg:{name:'⚡ 衝鋒槍',category:'武器',price:45000,description:'近距離壓制力優秀的自動武器，搶劫火力：劫匪 +3／警方 +2。每次行動消耗衝鋒槍彈藥箱 ×1。',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_shotgun:{name:'💥 霰彈槍',category:'武器',price:55000,description:'適合狹窄空間與防線突破，搶劫火力：劫匪 +2／警方 +3。每次行動消耗霰彈槍彈藥箱 ×1。',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_rifle:{name:'🎯 突擊步槍',category:'武器',price:90000,description:'攻守均衡的高火力裝備，搶劫火力：劫匪 +4／警方 +4。每次行動消耗突擊步槍彈藥箱 ×1。',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_m4a1:{name:'🔫 M4A1 自動步槍',category:'武器',price:105000,description:'穩定、均衡且易於控制的標準自動步槍，搶劫火力：劫匪 +4／警方 +4。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/m4a1.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_hk416:{name:'🔫 HK416 自動步槍',category:'武器',price:120000,description:'可靠度與精準壓制力優秀的高階步槍，搶劫火力：劫匪 +4／警方 +5。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/hk416.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_scar_l:{name:'🔫 SCAR-L 自動步槍',category:'武器',price:130000,description:'輕量模組化設計適合快速突入，搶劫火力：劫匪 +5／警方 +4。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/scar_l.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_ak47:{name:'🔫 AK-47 自動步槍',category:'武器',price:100000,description:'以強大火力與耐用性聞名的經典步槍，搶劫火力：劫匪 +5／警方 +3。每次行動消耗 7.62×39mm 彈藥箱 ×1。',image:'weapons/ak47.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_ak74m:{name:'🔫 AK-74M 自動步槍',category:'武器',price:110000,description:'後座力較易掌握的現代化步槍，搶劫火力：劫匪 +4／警方 +4。每次行動消耗 5.45×39mm 彈藥箱 ×1。',image:'weapons/ak74m.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_ak12:{name:'🔫 AK-12 自動步槍',category:'武器',price:150000,description:'兼具現代化操控與高火力的頂級步槍，搶劫火力：劫匪 +5／警方 +5。每次行動消耗 5.45×39mm 彈藥箱 ×1。',image:'weapons/ak12.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_fn_fal:{name:'🔫 FN FAL 自動步槍',category:'武器',price:135000,description:'使用大口徑彈藥、擁有強勁突破能力，搶劫火力：劫匪 +5／警方 +4。每次行動消耗 7.62×51mm NATO 彈藥箱 ×1。',image:'weapons/fn_fal.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_g3a3:{name:'🔫 G3A3 自動步槍',category:'武器',price:130000,description:'適合中遠距離封鎖與防線壓制，搶劫火力：劫匪 +4／警方 +5。每次行動消耗 7.62×51mm NATO 彈藥箱 ×1。',image:'weapons/g3a3.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_qbz95:{name:'🔫 QBZ-95 自動步槍',category:'武器',price:125000,description:'短巧無托結構適合狹窄環境作戰，搶劫火力：劫匪 +5／警方 +4。每次行動消耗 5.8×42mm 彈藥箱 ×1。',image:'weapons/qbz95.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_aug_a3:{name:'🔫 AUG A3 自動步槍',category:'武器',price:145000,description:'配備光學瞄具的高精準無托步槍，搶劫火力：劫匪 +4／警方 +5。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/aug_a3.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_golden_m4a1:{name:'🏆 黃金 M4A1',category:'武器',price:888888,description:'以黃金塗裝打造的限定 M4A1，兼具收藏價值與穩定火力，搶劫火力：劫匪 +6／警方 +6。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/golden/golden_m4a1.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_ak47:{name:'🏆 黃金 AK-47',category:'武器',price:988888,description:'經典 AK-47 的黃金限定版本，以強大突破力壓制防線，搶劫火力：劫匪 +7／警方 +5。每次行動消耗 7.62×39mm 彈藥箱 ×1。',image:'weapons/golden/golden_ak47.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_hk416:{name:'🏆 黃金 HK416',category:'武器',price:1088888,description:'高可靠度 HK416 的黃金收藏版本，適合精準而持續的火力壓制，搶劫火力：劫匪 +6／警方 +7。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/golden/golden_hk416.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_scar_l:{name:'🏆 黃金 SCAR-L',category:'武器',price:1188888,description:'模組化 SCAR-L 的黃金限定版本，能在突入與撤離時提供頂級火力，搶劫火力：劫匪 +7／警方 +6。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/golden/golden_scar_l.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_famas:{name:'🏆 黃金 FAMAS',category:'武器',price:1288888,description:'高射速無托步槍的黃金限定版本，適合短時間爆發壓制，搶劫火力：劫匪 +7／警方 +6。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/golden/golden_famas.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_g36c:{name:'🏆 黃金 G36C',category:'武器',price:1388888,description:'短管 G36C 的黃金特仕版本，在狹窄環境依然具備靈活操控與精準火力，搶劫火力：劫匪 +6／警方 +7。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/golden/golden_g36c.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_qbz95:{name:'🏆 黃金 QBZ-95',category:'武器',price:1488888,description:'QBZ-95 的黃金限定收藏版本，短巧槍身適合室內突破，搶劫火力：劫匪 +7／警方 +6。每次行動消耗 5.8×42mm 彈藥箱 ×1。',image:'weapons/golden/golden_qbz95.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_ak12:{name:'🏆 黃金 AK-12',category:'武器',price:1588888,description:'現代化 AK-12 的黃金頂級版本，將操控、可靠度與火力推向極致，搶劫火力：劫匪 +7／警方 +7。每次行動消耗 5.45×39mm 彈藥箱 ×1。',image:'weapons/golden/golden_ak12.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_aug_a3:{name:'🏆 黃金 AUG A3',category:'武器',price:1688888,description:'配備光學瞄具的黃金 AUG A3，擅長中距離精準封鎖，搶劫火力：劫匪 +6／警方 +7。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/golden/golden_aug_a3.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_k2:{name:'🏆 黃金 K2',category:'武器',price:1888888,description:'稀有 K2 的黃金限定版本，具備均衡且強悍的作戰性能，搶劫火力：劫匪 +7／警方 +7。每次行動消耗 5.56×45mm NATO 彈藥箱 ×1。',image:'weapons/golden/golden_k2.jpg',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_sniper:{name:'🔭 狙擊步槍',category:'武器',price:120000,description:'警方封鎖與遠距離掩護的頂級裝備，搶劫火力：劫匪 +2／警方 +5。每次行動消耗狙擊步槍彈藥箱 ×1。',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_m24_sws:{name:'🔭 M24 SWS',category:'武器',price:140000,description:'穩定可靠的軍用栓動狙擊槍，適合長距離精準掩護，搶劫火力：劫匪 +3／警方 +6。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/m24_sws.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_awp:{name:'🎯 AWP',category:'武器',price:180000,description:'威力與精準度兼具的經典狙擊槍，適合在關鍵時刻突破防線，搶劫火力：劫匪 +4／警方 +6。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/awp.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_barrett_m82a1:{name:'💥 Barrett M82A1',category:'武器',price:260000,description:'大口徑半自動反器材狙擊槍，擁有本系列最強正面壓制力，搶劫火力：劫匪 +6／警方 +6。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/barrett_m82a1.png',rarity:'神話',buff:'combat',unique:true,combatItem:true},
  weapon_dragunov_svd:{name:'🔭 Dragunov SVD',category:'武器',price:165000,description:'兼顧射速與精準度的半自動指定射手步槍，搶劫火力：劫匪 +4／警方 +5。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/dragunov_svd.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_cheytac_m200:{name:'🎯 CheyTac M200',category:'武器',price:240000,description:'專為超遠距離精密射擊設計的高階狙擊槍，搶劫火力：劫匪 +5／警方 +7。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/cheytac_m200.png',rarity:'神話',buff:'combat',unique:true,combatItem:true},
  weapon_kar98k:{name:'🪖 Kar98k',category:'武器',price:95000,description:'歷史悠久、結構可靠的經典栓動步槍，搶劫火力：劫匪 +3／警方 +4。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/kar98k.png',rarity:'稀有',buff:'combat',unique:true,combatItem:true},
  weapon_l96a1:{name:'🔭 L96A1',category:'武器',price:175000,description:'惡劣環境下仍能維持精準度的軍警用栓動狙擊槍，搶劫火力：劫匪 +4／警方 +6。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/l96a1.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_trg_22:{name:'🎯 TRG-22',category:'武器',price:155000,description:'輕量化且精準的戰術狙擊槍，適合快速部署與撤離，搶劫火力：劫匪 +4／警方 +5。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/trg_22.png',rarity:'史詩',buff:'combat',unique:true,combatItem:true},
  weapon_vsk_94:{name:'🌑 VSK-94',category:'武器',price:190000,description:'配備抑制器的低調狙擊系統，特別適合秘密突入，搶劫火力：劫匪 +5／警方 +5。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/vsk_94.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_psg1:{name:'🔭 PSG1',category:'武器',price:210000,description:'高精度半自動狙擊槍，能快速完成遠距離連續壓制，搶劫火力：劫匪 +5／警方 +6。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/snipers/psg1.png',rarity:'傳說',buff:'combat',unique:true,combatItem:true},
  weapon_golden_m24_sws:{name:'🏆 黃金 M24 SWS',category:'武器',price:988888,description:'黃金雕飾的 M24 SWS 收藏版，兼具精準掩護與頂級收藏價值，搶劫火力：劫匪 +5／警方 +8。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/m24_sws.png',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_awp:{name:'🏆 黃金 AWP',category:'武器',price:1188888,description:'高威力 AWP 的黃金限定版本，關鍵時刻能提供致命壓制，搶劫火力：劫匪 +6／警方 +8。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/awp.png',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_barrett_m82a1:{name:'🏆 黃金 Barrett M82A1',category:'武器',price:2888888,description:'黃金重裝反器材狙擊槍，本系列火力最高的終極收藏，搶劫火力：劫匪 +9／警方 +9。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/barrett_m82a1.png',rarity:'限定黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_dragunov_svd:{name:'🏆 黃金 Dragunov SVD',category:'武器',price:1388888,description:'金色半自動 SVD，在精準度與持續壓制之間取得平衡，搶劫火力：劫匪 +7／警方 +7。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/dragunov_svd.png',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_cheytac_m200:{name:'🏆 黃金 CheyTac M200',category:'武器',price:2588888,description:'超遠距離黃金精密狙擊系統，提供頂級警方封鎖能力，搶劫火力：劫匪 +8／警方 +9。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/cheytac_m200.png',rarity:'限定黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_kar98k:{name:'🏆 黃金 Kar98k',category:'武器',price:888888,description:'經典 Kar98k 的黃金典藏版，是黃金狙擊系列的入門收藏，搶劫火力：劫匪 +5／警方 +6。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/kar98k.png',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_l96a1:{name:'🏆 黃金 L96A1',category:'武器',price:1588888,description:'穩定可靠的 L96A1 黃金版，適合高風險環境的遠距離封鎖，搶劫火力：劫匪 +6／警方 +8。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/l96a1.png',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_trg_22:{name:'🏆 黃金 TRG-22',category:'武器',price:1488888,description:'輕量化 TRG-22 的黃金戰術版，擅長快速部署與撤離，搶劫火力：劫匪 +7／警方 +7。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/trg_22.png',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_vsk_94:{name:'🏆 黃金 VSK-94',category:'武器',price:1788888,description:'配備抑制器的黃金 VSK-94，兼具隱密性與高階火力，搶劫火力：劫匪 +8／警方 +7。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/vsk_94.png',rarity:'神話黃金',buff:'combat',unique:true,combatItem:true},
  weapon_golden_psg1:{name:'🏆 黃金 PSG1',category:'武器',price:2188888,description:'高精度半自動 PSG1 黃金版，可在遠距離持續封鎖目標，搶劫火力：劫匪 +8／警方 +8。每次行動消耗狙擊槍通用子彈 ×1。',image:'weapons/golden_snipers/psg1.png',rarity:'限定黃金',buff:'combat',unique:true,combatItem:true},
  ammo_pistol:{name:'📦 手槍通用子彈｜50 發',category:'彈藥',price:1800,description:'所有一般及黃金手槍、衝鋒槍皆可使用。每次搶劫行動消耗一箱，可重複購買並累積庫存。',rarity:'消耗品',buff:'combat',combatItem:true},
  ammo_9x19:{name:'📦 舊版 9×19mm 彈藥箱',category:'舊版彈藥',price:1800,description:'已自動兌換為手槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_45_acp:{name:'📦 舊版 .45 ACP 彈藥箱',category:'舊版彈藥',price:2200,description:'已自動兌換為手槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_57x28:{name:'📦 舊版 5.7×28mm 彈藥箱',category:'舊版彈藥',price:3200,description:'已自動兌換為手槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_50ae:{name:'📦 舊版 .50 AE 彈藥箱',category:'舊版彈藥',price:4000,description:'已自動兌換為手槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_smg:{name:'📦 舊版衝鋒槍彈藥箱',category:'舊版彈藥',price:2500,description:'已自動兌換為手槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_shotgun:{name:'📦 霰彈槍通用子彈｜12 發',category:'彈藥',price:3000,description:'所有霰彈槍皆可使用。每次搶劫行動消耗一箱，可重複購買並累積庫存。',rarity:'消耗品',buff:'combat',combatItem:true},
  ammo_rifle:{name:'📦 步槍通用子彈｜30 發',category:'彈藥',price:4000,description:'所有一般及黃金突擊步槍皆可使用。每次搶劫行動消耗一箱，可重複購買並累積庫存。',rarity:'消耗品',buff:'combat',combatItem:true},
  ammo_556_nato:{name:'📦 舊版 5.56 NATO 彈藥箱',category:'舊版彈藥',price:4200,description:'已自動兌換為步槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_545x39:{name:'📦 舊版 5.45×39mm 彈藥箱',category:'舊版彈藥',price:4000,description:'已自動兌換為步槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_762x39:{name:'📦 舊版 7.62×39mm 彈藥箱',category:'舊版彈藥',price:4500,description:'已自動兌換為步槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_762x51_nato:{name:'📦 舊版 7.62 NATO 彈藥箱',category:'舊版彈藥',price:5200,description:'已自動兌換為步槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_58x42:{name:'📦 舊版 5.8×42mm 彈藥箱',category:'舊版彈藥',price:4300,description:'已自動兌換為步槍通用子彈。',rarity:'停用',buff:'combat',combatItem:true,forSale:false},
  ammo_sniper:{name:'📦 狙擊槍通用子彈｜10 發',category:'彈藥',price:5000,description:'所有狙擊槍皆可使用。每次搶劫行動消耗一箱，可重複購買並累積庫存。',rarity:'消耗品',buff:'combat',combatItem:true},
  sedan:{name:'🚗 豪華轎車',category:'汽車',price:30000,description:'低調舒適的 Lexus LS500 豪華座駕。',image:'vehicles/luxury_sedan.png'},
  suzuki_every:{name:'📦 Suzuki Every 工作廂型車',category:'汽車',price:72000,description:'車身小巧、載貨空間充足的實用廂型車，能提高合法工作的每日收入。',image:'vehicles/suzuki_every.jpg',rarity:'稀有',buff:'work'},
  rocket_bunny_rx7:{name:'🔥 Mazda RX-7 FD 轉子戰魂',category:'汽車',price:420000,description:'經典轉子跑車，可自由搭配原廠、RE Amemiya、Rocket Bunny 與 VeilSide Fortune 外觀套件，特別擅長高速撤離。',image:'vehicles/rocket_bunny_rx7.jpg',rarity:'傳說',buff:'getaway'},
  toyota_gr86_blue_limit:{name:'🌅 Toyota GR86 蒼藍落日典藏',category:'汽車',price:3888888,description:'僅販售一週的蒼藍 GR86 像素典藏版。夕陽賽道、黑色車頂與高階空力外觀共同構成不可復刻的限時收藏，售完下架後仍可永久持有、展示及交易。',image:'supercars/toyota_gr86_blue_limit_pixel.png',rarity:'一週限時神話典藏',buff:'getaway',buffMultiplier:3.5,maxOwned:1,saleEndsAt:Date.parse('2026-08-03T23:59:59+08:00')},
  toyota_supra_mk4:{name:'🐉 Toyota Supra MK4 渦輪傳說',category:'汽車',price:680000,description:'2JZ 渦輪直六所孕育的街頭傳奇。汽車盲盒中的傳說隱藏車款，珍珠白原廠車身已完成車庫改裝基底。',image:'supercars/toyota_supra_mk4.png',rarity:'傳說隱藏',buff:'getaway',forSale:false,blindBox:true,hiddenInPack:true},
  nissan_gtr_r35_nismo:{name:'🏁 Nissan GT-R R35 Nismo 黑武士',category:'汽車',price:980000,description:'Nismo 強化動力、四輪驅動與賽道空力套件集於一身，是甩開追兵的頂級公路戰神。',image:'vehicles/nissan_gtr_r35_nismo.jpg',rarity:'神話',buff:'getaway'},
  toyota_hilux_gr:{name:'🛻 Toyota Hilux GR 越野工作王',category:'汽車',price:260000,description:'堅固可靠的四輪驅動貨卡，無論載運工具或長途工作都能提升每日工作收益。',image:'vehicles/toyota_hilux_gr.jpg',rarity:'史詩',buff:'work'},
  honda_nsx_red:{name:'🔴 Honda NSX 赤紅傳奇',category:'汽車',price:780000,description:'中置引擎與精準操控交織出的日系超跑傳奇，華麗登場能為賭場之夜帶來額外好運。',image:'vehicles/honda_nsx_red.jpg',rarity:'傳說',buff:'casino'},
  toyota_vios_2003:{name:'🩶 Toyota Vios 2003 經典代步',category:'汽車',price:45000,description:'保養簡單、油耗經濟的可靠房車，日常代步能降低資產商城的消費負擔。',image:'vehicles/toyota_vios_2003.jpg',rarity:'稀有',buff:'discount'},
  luxury_bentley:{name:'🪽 豪華房車｜Bentley Flying Spur',category:'汽車',price:680000,description:'英倫手工豪華房車，兼具舒適座艙與強勁動力，為車主拓展高端生意人脈。',image:'vehicles/luxury_bentley_flying_spur.jpg',rarity:'傳說',buff:'work'},
  luxury_rolls_royce:{name:'👑 豪華房車｜Rolls-Royce Phantom',category:'汽車',price:1500000,description:'極致寧靜與尊榮的旗艦房車，奢華後座能讓車主獲得更充分的休息。',image:'vehicles/luxury_rolls_royce_phantom.jpg',rarity:'神話',buff:'stamina'},
  luxury_century:{name:'🦅 豪華房車｜Toyota Century',category:'汽車',price:820000,description:'低調莊重的日系御用旗艦，專屬禮遇可降低資產商城的消費負擔。',image:'vehicles/luxury_toyota_century.jpg',rarity:'傳說',buff:'discount'},
  luxury_maybach:{name:'💎 豪華房車｜Mercedes-Maybach S-Class',category:'汽車',price:1100000,description:'總裁級移動行宮，精緻內裝與專屬服務能為賭場之夜帶來額外好運。',image:'vehicles/luxury_maybach_s_class.jpg',rarity:'神話',buff:'casino'},
  luxury_bmw_m7:{name:'🏁 豪華房車｜BMW M7',category:'汽車',price:560000,description:'豪華房車與高性能操控的結合，危急時刻也能迅速甩開追兵。',image:'vehicles/luxury_bmw_m7.jpg',rarity:'史詩',buff:'getaway'},
  blind_corolla:{name:'🎴 隱藏 Corolla AE86',category:'汽車',price:250000,description:'汽車盲盒中的隱藏傳奇車款，極低機率才能收藏。',image:'blindbox/corolla_ae86.jpg',rarity:'隱藏',buff:'getaway',forSale:false,blindBox:true},
  blind_totoro_catbus:{name:'🌳 龍貓公車',category:'汽車',price:600000,description:'只在雨夜與森林深處現身的傳說隱藏車輛，能穿越尋常道路無法抵達的撤離路線。',image:'blindbox/totoro_catbus.jpg',rarity:'傳說隱藏',buff:'getaway',forSale:false,blindBox:true},
  blind_240z:{name:'🏁 Fairlady 240Z 暮色傳奇',category:'汽車',price:140000,description:'經典長車頭雙門跑車，兼具收藏價值與敏捷的撤離能力。',image:'blindbox/fairlady_240z.jpg',rarity:'史詩',buff:'getaway',forSale:false,blindBox:true},
  blind_mazda3:{name:'🌃 夜影 Mazda 3',category:'汽車',price:35000,description:'適合每日通勤與夜間工作的靈活掀背車。',image:'blindbox/mazda3.jpg',rarity:'一般',buff:'work',forSale:false,blindBox:true},
  blind_yaris:{name:'🌙 月光 Yaris',category:'汽車',price:25000,description:'輕巧省油的城市小車，讓日常採購更加划算。',image:'blindbox/yaris.jpg',rarity:'一般',buff:'discount',forSale:false,blindBox:true},
  blind_galant:{name:'🌸 Galant VR-4 傳奇',category:'汽車',price:80000,description:'四輪驅動渦輪性能房車，特別擅長高速撤離。',image:'blindbox/galant_vr4.jpg',rarity:'稀有',buff:'getaway',forSale:false,blindBox:true},
  blind_accord:{name:'🌌 深夜 Accord',category:'汽車',price:45000,description:'舒適耐用的經典房車，提供更好的每日休息品質。',image:'blindbox/accord.jpg',rarity:'稀有',buff:'stamina',forSale:false,blindBox:true},
  blind_silvia_s13:{name:'🌑 Silvia S13 夜行者',category:'汽車',price:60000,description:'靈巧的後驅街車，適合在狹窄街道迅速撤離。',image:'blindbox/silvia_s13.jpg',rarity:'稀有',buff:'getaway',forSale:false,blindBox:true},
  blind_rx7_fd:{name:'🤍 RX-7 FD 白色彗星',category:'汽車',price:110000,description:'流線車身與轉子動力兼具，能為賭場之夜帶來額外好運。',image:'blindbox/rx7_fd.jpg',rarity:'史詩',buff:'casino',forSale:false,blindBox:true},
  blind_rx7_fc:{name:'💡 RX-7 FC 白色傳奇',category:'汽車',price:85000,description:'經典跳燈轉子跑車，收藏與高速逃脫能力兼備。',image:'blindbox/rx7_fc.jpg',rarity:'稀有',buff:'getaway',forSale:false,blindBox:true},
  blind_mirage:{name:'🩶 Mitsubishi Mirage 城市號',category:'汽車',price:18000,description:'樸實可靠的日常代步車，適合往返各種合法工作。',image:'blindbox/mirage.jpg',rarity:'一般',buff:'work',forSale:false,blindBox:true},
  blind_corolla_city:{name:'🔧 Toyota Corolla 實用派',category:'汽車',price:22000,description:'保養容易又節省開銷的實用房車，帶來商城會員優惠。',image:'blindbox/corolla_city.jpg',rarity:'一般',buff:'discount',forSale:false,blindBox:true},
  blind_s2000:{name:'🌸 Honda S2000 月夜敞篷',category:'汽車',price:95000,description:'高轉速敞篷跑車，夜間巡航後能獲得更充足的休息。',image:'blindbox/s2000.jpg',rarity:'史詩',buff:'stamina',forSale:false,blindBox:true},
  ford_focus:{name:'🔵 Ford Focus 都會藍星',category:'汽車',price:45000,description:'靈活實用的福特掀背車，適合穿梭城市完成各種合法工作。',image:'blindbox/ford/ford_focus.jpg',rarity:'一般',buff:'work',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_explorer:{name:'🏙️ Ford Explorer 城市探險家',category:'汽車',price:80000,description:'寬敞舒適的家庭休旅，長途移動後仍能保有充足精神。',image:'blindbox/ford/ford_explorer.jpg',rarity:'稀有',buff:'stamina',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_f150_raptor:{name:'🛻 Ford F-150 Raptor 猛禽',category:'汽車',price:130000,description:'能征服惡劣地形的高性能皮卡，載貨與工作效率同樣強悍。',image:'blindbox/ford/ford_f150_raptor.jpg',rarity:'稀有',buff:'work',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_focus_rs:{name:'💙 Ford Focus RS 藍色閃電',category:'汽車',price:160000,description:'四輪驅動性能鋼砲，狹窄街道也能迅速甩開追兵。',image:'blindbox/ford/ford_focus_rs.jpg',rarity:'史詩',buff:'getaway',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_mustang_gt:{name:'🐎 Ford Mustang GT 黑影野馬',category:'汽車',price:220000,description:'美式 V8 肌肉跑車，充滿氣勢的登場能替賭場之夜帶來好運。',image:'blindbox/ford/ford_mustang_gt.jpg',rarity:'史詩',buff:'casino',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_shelby_gt500:{name:'🐍 Ford Shelby GT500 藍蛇',category:'汽車',price:420000,description:'機械增壓 V8 與 Shelby 賽道血統結合的強悍公路猛獸。',image:'blindbox/ford/ford_shelby_gt500.jpg',rarity:'傳說',buff:'getaway',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_gt_2017:{name:'🏁 Ford GT 新世代藍焰',category:'汽車',price:800000,description:'低風阻車身與賽車科技打造的新世代超跑，是福特車包的頂級收藏。',image:'blindbox/ford/ford_gt_2017.jpg',rarity:'神話',buff:'getaway',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_gt_heritage:{name:'6️⃣ Ford GT 經典傳承版',category:'汽車',price:650000,description:'向利曼傳奇致敬的經典塗裝超跑，收藏價值與牌桌幸運兼具。',image:'blindbox/ford/ford_gt_heritage.jpg',rarity:'傳說',buff:'casino',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_fiesta_rally:{name:'❄️ Ford Fiesta RS 冰雪拉力',category:'汽車',price:280000,description:'為冰雪拉力賽打造的四輪驅動性能鋼砲，在低抓地力與狹窄山路仍能保持驚人的撤離速度。',image:'blindbox/ford/ford_fiesta_rally.jpg',rarity:'史詩',buff:'getaway',forSale:false,blindBox:true,blindBoxPack:'ford'},
  ford_mustang_1964_hidden:{name:'🎴 Ford Mustang 初代｜1964½',category:'汽車',price:900000,description:'開啟美式肌肉車傳奇的初代野馬，只有極少數收藏家能從福特車包中發現這輛隱藏經典。',image:'blindbox/ford/ford_mustang_1964_hidden.jpg',rarity:'傳說隱藏',buff:'casino',forSale:false,blindBox:true,blindBoxPack:'ford',hiddenInPack:true},
  supercar:{name:'🪽 奧斯頓火神 Vulcan',category:'汽車',price:1900000,description:'賽道級限量猛獸，以強大下壓力和爆發加速統治夜間道路。',image:'supercars/aston_vulcan.jpg',rarity:'限定',buff:'getaway'},
  m3_gtr:{name:'🏁 M3 GTR 夜行戰神',category:'汽車',price:420000,description:'經典街道競速機器，兼具耐用性與甩開追兵的強悍速度。',image:'supercars/m3_gtr.jpg',rarity:'傳說',buff:'getaway'},
  purple_street_scooter:{name:'🛵 紫電街頭勁戰',category:'機車',price:35000,description:'台灣街頭風格的紫色改裝速克達。',image:'motorcycles/purple_street_scooter.png',rarity:'稀有'},
  orange_dirtbike:{name:'🏍️ 橘焰越野獵手',category:'機車',price:45000,description:'適合泥地與荒野路線的輕量越野車。',image:'motorcycles/orange_dirtbike.png',rarity:'稀有'},
  blue_naked:{name:'🏍️ 藍鋼街車',category:'機車',price:55000,description:'經典四缸街車，均衡而耐看。',image:'motorcycles/blue_naked.png',rarity:'稀有'},
  bosozoku:{name:'🏍️ 夜露死苦暴走號',category:'機車',price:60000,description:'高背座椅與暴走族塗裝，辨識度極高。',image:'motorcycles/bosozoku.png',rarity:'史詩'},
  wasteland_raider:{name:'🏍️ 荒野掠奪者',category:'機車',price:70000,description:'裝甲、探照燈與廢土風格的生存戰駒。',image:'motorcycles/wasteland_raider.png',rarity:'史詩'},
  electric_scooter:{name:'🛵 蒼藍電能速克達',category:'機車',price:75000,description:'安靜迅速的未來電動速克達。',image:'motorcycles/electric_scooter.png',rarity:'史詩'},
  red_touring:{name:'🏍️ 赤峰巡航者',category:'機車',price:95000,description:'兼顧山路操控與長途旅行的運動旅行車。',image:'motorcycles/red_touring.png',rarity:'史詩'},
  purple_chopper:{name:'🏍️ 紫焰美式嬉皮',category:'機車',price:110000,description:'長前叉與紫焰塗裝的訂製美式機車。',image:'motorcycles/purple_chopper.png',rarity:'傳說'},
  red_falcon:{name:'🏍️ 赤焰獵鷹',category:'機車',price:120000,description:'鮮紅全整流罩仿賽，為速度而生。',image:'motorcycles/red_falcon.png',rarity:'傳說'},
  silver_cruiser:{name:'🏍️ 銀翼公路之王',category:'機車',price:130000,description:'鍍鉻與大排量氣勢兼具的公路巡航車。',image:'motorcycles/silver_cruiser.png',rarity:'傳說'},
  platinum_tourer:{name:'🏍️ 白金陸上郵輪',category:'機車',price:180000,description:'配備大型風鏡、行李箱與豪華後座的旗艦旅行車。',image:'motorcycles/platinum_tourer.png',rarity:'神話'},
  neon_nuclear:{name:'🏍️ 霓虹核能戰駒',category:'機車',price:300000,description:'以發光核心驅動的賽博龐克未來機車。',image:'motorcycles/neon_nuclear.png',rarity:'神話'},
  shadow_hoverbike:{name:'🚀 幽影噴射飛車',category:'機車',price:750000,description:'具備噴射推進與短距離懸浮能力的終極座駕。',image:'motorcycles/shadow_hoverbike.png',rarity:'限定'},
  dakar_911:{name:'🏜️ 沙漠征服者 911',category:'汽車',price:280000,description:'越野化超級跑車，能在沙地與崎嶇道路保持高速撤離。',image:'supercars/dakar_911.jpg',rarity:'傳說',buff:'getaway'},
  neon_918:{name:'🌃 霓虹幻影 918',category:'汽車',price:520000,description:'混合動力霓虹超跑，出入賭場時總能帶來額外好運。',image:'supercars/neon_918.jpg',rarity:'傳說',buff:'casino'},
  midnight_m8:{name:'🌌 午夜藍焰 M8',category:'汽車',price:260000,description:'低調豪華的高速 GT，拓展人脈並提升合法工作的收益。',image:'supercars/midnight_m8.jpg',rarity:'史詩',buff:'work'},
  silver_r34:{name:'🩶 白銀戰神 R34',category:'汽車',price:320000,description:'經典街道戰神，改裝後的加速性能特別適合甩開追兵。',image:'supercars/silver_r34.jpg',rarity:'傳說',buff:'getaway'},
  azure_hypercar:{name:'🌊 蔚藍海岸皇者',category:'汽車',price:900000,description:'海岸限定頂級超跑，車主可享有豪華商城的尊榮待遇。',image:'supercars/azure_hypercar.jpg',rarity:'神話',buff:'discount'},
  crimson_bull:{name:'🔥 赤焰狂牛',category:'汽車',price:1100000,description:'暴烈而迅捷的紅色超跑，是銀行警報響起後最可靠的逃生利器。',image:'supercars/crimson_bull.jpg',rarity:'神話',buff:'getaway'},
  alpine_legend:{name:'🏔️ 雪峰經典傳奇',category:'汽車',price:750000,description:'收藏級復古超跑，長途巡航座艙讓車主每天保持充沛體力。',image:'supercars/alpine_legend.jpg',rarity:'傳說',buff:'stamina'},
  night_reaper:{name:'🖤 暗夜收割者',category:'汽車',price:1600000,description:'黑橙塗裝的極速猛獸，所到之處總伴隨高額賭場派彩。',image:'supercars/night_reaper.jpg',rarity:'神話',buff:'casino'},
  orbital_silver:{name:'🛰️ 星環銀翼',category:'汽車',price:2800000,description:'能在軌道競速場奔馳的未來超跑，提供頂級休息與維生系統。',image:'supercars/orbital_silver.jpg',rarity:'限定',buff:'stamina'},
  orbital_silver_omega:{name:'🌠 星環銀翼 Ω',category:'汽車',price:3800000,description:'星環銀翼的終極限量強化版，專為最高額牌局與收藏家打造。',image:'supercars/orbital_silver.jpg',rarity:'限定',buff:'casino'},
  mystery_huayra:{name:'🎁 經典神秘風神',category:'汽車',price:5500000,description:'幸運輪盤曾經推出的珍稀收藏級超跑，永久增益為商城車輛的 2 倍。',image:'supercars/mystery_huayra.jpg',rarity:'輪盤典藏',buff:'getaway',forSale:false,wheelPrize:true},
  ah6m_little_bird:{name:'🚁 AH-6M Little Bird 小鳥直升機',category:'飛行器',price:650000,description:'輕巧靈活的像素風特勤直升機，適合城市短程巡航與快速撤離。',image:'aircraft/ah6m_little_bird.png',rarity:'史詩',buff:'getaway',buffMultiplier:1.5},
  t129_atak:{name:'🚁 T129 ATAK 攻擊直升機',category:'飛行器',price:1450000,description:'兼具速度與機動性的像素風雙座直升機，能提升高風險行動的撤離效率。',image:'aircraft/t129_atak.png',rarity:'傳說',buff:'getaway',buffMultiplier:1.7},
  eurocopter_tiger:{name:'🐯 Eurocopter Tiger 虎式直升機',category:'飛行器',price:1750000,description:'輪廓銳利、反應敏捷的像素風虎式直升機，是停機坪中的高階收藏。',image:'aircraft/eurocopter_tiger.png',rarity:'傳說',buff:'getaway',buffMultiplier:1.8},
  z10_attack_helicopter:{name:'🐉 Z-10 霹靂火直升機',category:'飛行器',price:1850000,description:'深色機身與重裝外觀兼具的像素風直升機，能協助玩家突破封鎖。',image:'aircraft/z10_attack_helicopter.png',rarity:'傳說',buff:'getaway',buffMultiplier:1.8},
  ah64d_saraf:{name:'🦂 AH-64D Saraf 沙漠戰蠍',category:'飛行器',price:2000000,description:'沙漠塗裝的像素風重型直升機，提供可靠的空中撤離支援。',image:'aircraft/ah64d_saraf.png',rarity:'神話',buff:'getaway',buffMultiplier:2},
  mi24_35_hind:{name:'🐊 Mi-24/35 Hind 雌鹿直升機',category:'飛行器',price:2100000,description:'厚重機身與強烈存在感兼備的像素風經典直升機，適合長距離撤離。',image:'aircraft/mi24_35_hind.png',rarity:'神話',buff:'getaway',buffMultiplier:2},
  mi28n_havoc:{name:'🌪️ Mi-28N Havoc 浩劫直升機',category:'飛行器',price:2200000,description:'暗色塗裝的像素風重型直升機，在惡劣環境中仍能穩定執行撤離。',image:'aircraft/mi28n_havoc.png',rarity:'神話',buff:'getaway',buffMultiplier:2.2},
  ka52_alligator:{name:'🐊 Ka-52 Alligator 短吻鱷',category:'飛行器',price:2400000,description:'同軸雙旋翼造型醒目的像素風直升機，擁有頂級空中機動能力。',image:'aircraft/ka52_alligator.png',rarity:'神話',buff:'getaway',buffMultiplier:2.3},
  ah64e_apache:{name:'🦅 AH-64E Apache 守護者',category:'飛行器',price:2600000,description:'美軍塗裝的像素風頂級直升機，是兼具收藏價值與撤離能力的停機坪旗艦。',image:'aircraft/ah64e_apache.png',rarity:'限定',buff:'getaway',buffMultiplier:2.5},
  skylark_private_helicopter:{name:'🪽 雲雀私人直升機',category:'飛行器',price:520000,description:'藍白塗裝的輕型像素風直升機，適合入門收藏、短程巡航與靈活撤離。',image:'aircraft/skylark_private_helicopter.png',rarity:'史詩',buff:'getaway',buffMultiplier:1.2},
  obsidian_city_helicopter:{name:'🌑 黑曜都市直升機',category:'飛行器',price:900000,description:'全黑低調塗裝搭配都會停機坪風格，能在封鎖區中迅速接走玩家。',image:'aircraft/obsidian_city_helicopter.png',rarity:'傳說',buff:'getaway',buffMultiplier:1.5},
  silverline_business_helicopter:{name:'💼 銀線商務直升機',category:'飛行器',price:1100000,description:'銀白商務塗裝與寬敞座艙兼具，能拓展高階人脈並提高合法工作收益。',image:'aircraft/silverline_business_helicopter.png',rarity:'傳說',buff:'work',buffMultiplier:1.5},
  blue_bay_executive_helicopter:{name:'🌊 藍灣行政直升機',category:'飛行器',price:1250000,description:'深藍行政塗裝與舒適客艙帶來從容旅程，提升玩家每日體力上限。',image:'aircraft/blue_bay_executive_helicopter.png',rarity:'傳說',buff:'stamina',buffMultiplier:1.5},
  crimson_rescue_helicopter:{name:'🚨 赤焰救援直升機',category:'飛行器',price:1400000,description:'醒目的紅白救援塗裝適合緊急撤離，在高風險行動中提供可靠支援。',image:'aircraft/crimson_rescue_helicopter.png',rarity:'傳說',buff:'getaway',buffMultiplier:1.8},
  black_gold_vip_helicopter:{name:'👑 黑金帝王直升機',category:'飛行器',price:2200000,description:'黑金專屬塗裝與尊榮徽記彰顯頂級身分，能為賭場派彩帶來額外好運。',image:'aircraft/black_gold_vip_helicopter.png',rarity:'神話',buff:'casino',buffMultiplier:2},
  desert_utility_helicopter:{name:'🏜️ 沙漠拓荒直升機',category:'飛行器',price:850000,description:'耐用的沙色多用途像素風直升機，能支援偏遠地區運輸並提高工作收益。',image:'aircraft/desert_utility_helicopter.png',rarity:'史詩',buff:'work',buffMultiplier:1.3},
  arctic_heavy_transport_helicopter:{name:'❄️ 極地重型運輸直升機',category:'飛行器',price:1800000,description:'大型銀白運輸機艙能承受長途與惡劣環境，提供更充足的休息與體力。',image:'aircraft/arctic_heavy_transport_helicopter.png',rarity:'神話',buff:'stamina',buffMultiplier:2},
  crimson_coast_helicopter:{name:'🌅 緋紅海岸直升機',category:'飛行器',price:1650000,description:'海岸紅色塗裝搭配流線機身，擅長跨越城市與海岸封鎖快速撤離。',image:'aircraft/crimson_coast_helicopter.png',rarity:'傳說',buff:'getaway',buffMultiplier:2},
  blue_white_light_helicopter:{name:'🚁 藍白巡航輕型直升機',category:'飛行器',price:480000,description:'靈活可靠的入門私人直升機，適合短程巡航、停機坪收藏與快速撤離。',image:'aircraft/blue_white_light_helicopter.jpg',rarity:'史詩',buff:'getaway'},
  white_falcon_tactical_helicopter:{name:'🦅 白隼戰術直升機',category:'飛行器',price:2400000,description:'配備軍規航電與全天候飛行能力的高階戰術直升機，能從城市封鎖與海岸追捕中迅速撤離。',image:'aircraft/white_falcon_tactical_helicopter.png',rarity:'神話',buff:'getaway'},
  night_raven_special_ops_helicopter:{name:'🐦‍⬛ 暗鴉特勤直升機',category:'飛行器',price:2800000,description:'黑色低空突入機身搭載完整特勤小隊，擅長穿梭高樓、突破封鎖並執行高風險撤離。',image:'aircraft/night_raven_special_ops_helicopter.png',rarity:'神話',buff:'getaway'},
  helicopter:{name:'🚁 A1 都會私人直升機',category:'飛行器',price:1200000,description:'適合城市屋頂起降的高級私人直升機，能快速撤離銀行封鎖區。',image:'aircraft/private_helicopter.jpg',rarity:'傳說',buff:'getaway'},
  jet:{name:'🚁 黑鷹戰術直升機',category:'飛行器',price:3600000,description:'具備重型運輸與惡劣天候能力的軍規直升機，是最高階的空中撤離資產。',image:'aircraft/military_helicopter.jpg',rarity:'限定',buff:'getaway'},
  boeing_747_400:{name:'✈️ Boeing 747-400 空中女王',category:'飛行器',price:4800000,description:'經典四引擎大型客機，龐大運量能拓展跨國航線並大幅提高合法工作收益。',image:'aircraft/passenger/boeing_747_400.png',rarity:'傳說',buff:'work',buffMultiplier:2},
  airbus_a380_800:{name:'🏙️ Airbus A380-800 空中城堡',category:'飛行器',price:6800000,description:'雙層超大型旗艦客機，頂級套房與寬敞客艙讓持有者每天保持充沛體力。',image:'aircraft/passenger/airbus_a380_800.png',rarity:'限定',buff:'stamina',buffMultiplier:2.5},
  boeing_777_300er:{name:'🌏 Boeing 777-300ER 寰宇航線',category:'飛行器',price:5500000,description:'兼具超長航程與高載客量的遠程客機，能穩定拓展全球商務收益。',image:'aircraft/passenger/boeing_777_300er.png',rarity:'神話',buff:'work',buffMultiplier:2.3},
  airbus_a350_1000:{name:'🪽 Airbus A350-1000 碳纖翼王',category:'飛行器',price:5200000,description:'新世代碳纖維廣體客機，以高效率航線降低各項高級商城採購成本。',image:'aircraft/passenger/airbus_a350_1000.png',rarity:'神話',buff:'discount',buffMultiplier:2},
  boeing_787_9_dreamliner:{name:'🌙 Boeing 787-9 夢幻客機',category:'飛行器',price:4600000,description:'低艙壓與高濕度客艙帶來舒適長途旅程，可有效提升玩家每日體力上限。',image:'aircraft/passenger/boeing_787_9_dreamliner.png',rarity:'傳說',buff:'stamina',buffMultiplier:2},
  airbus_a321neo:{name:'📈 Airbus A321neo 新航商務',category:'飛行器',price:2600000,description:'航程與營運效率兼備的窄體客機，適合經營高頻商務航線並提高工作收益。',image:'aircraft/passenger/airbus_a321neo.png',rarity:'史詩',buff:'work',buffMultiplier:1.6},
  boeing_737_max_8:{name:'☁️ Boeing 737 MAX 8 雲端快線',category:'飛行器',price:2400000,description:'高效率中程客機，密集航班網路能為玩家帶來穩定的合法收入。',image:'aircraft/passenger/boeing_737_max_8.png',rarity:'史詩',buff:'work',buffMultiplier:1.5,forSale:false},
  airbus_a320neo:{name:'🌊 Airbus A320neo 藍翼航班',category:'飛行器',price:2200000,description:'靈活省油的主力窄體客機，透過規模採購讓資產商城價格更加優惠。',image:'aircraft/passenger/airbus_a320neo.png',rarity:'史詩',buff:'discount',buffMultiplier:1.5},
  embraer_e190_e2:{name:'⭐ Embraer E190-E2 星際支線',category:'飛行器',price:1600000,description:'舒適安靜的新世代支線客機，適合建立區域航網並增加工作收益。',image:'aircraft/passenger/embraer_e190_e2.png',rarity:'稀有',buff:'work',buffMultiplier:1.3},
  bombardier_crj900:{name:'🌆 Bombardier CRJ900 城際快線',category:'飛行器',price:1300000,description:'可靠的區域噴射客機，以快速周轉航班協助玩家累積穩定工作收入。',image:'aircraft/passenger/bombardier_crj900.png',rarity:'稀有',buff:'work',buffMultiplier:1.2},
  boeing_787_9_midnight:{name:'🌑 Boeing 787-9 夢幻夜航',category:'飛行器',price:5600000,description:'全黑低調塗裝的遠程夢幻客機，兼具跨洲航程與頂級商務收益。',image:'aircraft/passenger/three_airliners/boeing_787_9_midnight_side.png',images:['aircraft/passenger/three_airliners/boeing_787_9_midnight_side.png','aircraft/passenger/three_airliners/boeing_787_9_midnight_top.png','aircraft/passenger/three_airliners/boeing_787_9_midnight_front.png'],randomImage:true,rarity:'神話',buff:'work',buffMultiplier:2.4},
  airbus_a350_1000_midnight:{name:'🖤 Airbus A350-1000 黑曜遠征',category:'飛行器',price:6200000,description:'黑曜塗裝的新世代廣體旗艦，以高效率跨國航線帶來頂級工作收益。',image:'aircraft/passenger/three_airliners/airbus_a350_1000_midnight_side.png',images:['aircraft/passenger/three_airliners/airbus_a350_1000_midnight_side.png','aircraft/passenger/three_airliners/airbus_a350_1000_midnight_top.png','aircraft/passenger/three_airliners/airbus_a350_1000_midnight_front.png'],randomImage:true,rarity:'限定',buff:'work',buffMultiplier:2.6},
  embraer_e195_e2_midnight:{name:'🌌 Embraer E195-E2 暗夜星線',category:'飛行器',price:2200000,description:'全黑支線客機靈活串聯城市航點，穩定擴張區域商務版圖。',image:'aircraft/passenger/three_airliners/embraer_e195_e2_midnight_side.png',images:['aircraft/passenger/three_airliners/embraer_e195_e2_midnight_side.png','aircraft/passenger/three_airliners/embraer_e195_e2_midnight_top.png','aircraft/passenger/three_airliners/embraer_e195_e2_midnight_front.png'],randomImage:true,rarity:'傳說',buff:'work',buffMultiplier:1.7},
  boeing_787_9_snow:{name:'🤍 Boeing 787-9 雪翼夢航',category:'飛行器',price:5200000,description:'全白雪翼塗裝搭配舒適長程客艙，能顯著提高每日體力上限。',image:'aircraft/passenger/three_airliners/boeing_787_9_snow_side.png',images:['aircraft/passenger/three_airliners/boeing_787_9_snow_side.png','aircraft/passenger/three_airliners/boeing_787_9_snow_top.png','aircraft/passenger/three_airliners/boeing_787_9_snow_front.png'],randomImage:true,rarity:'神話',buff:'stamina',buffMultiplier:2.3},
  airbus_a350_1000_snow:{name:'🪽 Airbus A350-1000 白羽旗艦',category:'飛行器',price:5900000,description:'純白塗裝的碳纖維廣體旗艦，以尊榮採購網絡降低商城消費成本。',image:'aircraft/passenger/three_airliners/airbus_a350_1000_snow_side.png',images:['aircraft/passenger/three_airliners/airbus_a350_1000_snow_side.png','aircraft/passenger/three_airliners/airbus_a350_1000_snow_top.png','aircraft/passenger/three_airliners/airbus_a350_1000_snow_front.png'],randomImage:true,rarity:'限定',buff:'discount',buffMultiplier:2.4},
  embraer_e195_e2_snow:{name:'☁️ Embraer E195-E2 白雲快線',category:'飛行器',price:1950000,description:'純白新世代支線客機，以快速周轉航班提供可靠的工作收益。',image:'aircraft/passenger/three_airliners/embraer_e195_e2_snow_side.png',images:['aircraft/passenger/three_airliners/embraer_e195_e2_snow_side.png','aircraft/passenger/three_airliners/embraer_e195_e2_snow_top.png','aircraft/passenger/three_airliners/embraer_e195_e2_snow_front.png'],randomImage:true,rarity:'史詩',buff:'work',buffMultiplier:1.5},
  puppy_luxury_airliner:{name:'🐶 萌犬豪華客機',category:'飛行器',price:7880000,description:'粉金珍珠塗裝、萌犬主題套房與雲端甜點吧組成的夢幻廣體客機；限定級舒適客艙可大幅提升每日體力，並以頂級機隊價值提高航空公司航線營收。',image:'aircraft/passenger/puppy_luxury_airliner.png',rarity:'限定',buff:'stamina',buffMultiplier:2.8},
  boeing_777_300er_lucky_wings:{name:'🐦‍⬛ Boeing 777-300ER 星光八哥號',category:'飛行器',price:8880000,description:'深藍星空、金色幸運紋章與八哥彩繪交織而成的特殊塗裝旗艦；華麗機艙能提升賭場派彩運勢，也可投入航空公司的長程航線。',image:'aircraft/passenger/boeing_777_300er_lucky_wings_special.png',rarity:'限定',buff:'casino',buffMultiplier:3,forSale:true},
  boeing_777_300er_myna_starlight:{name:'🐦 Boeing 777-300ER 星羽文鳥號',category:'飛行器',price:9280000,description:'以深色羽翼、白色頰羽與星光金線打造的文鳥主題特殊塗裝；頂級遠程客艙可拓展全球商務收益，也可投入航空公司的長程航線。',image:'aircraft/passenger/boeing_777_300er_myna_starlight_special.png',rarity:'限定',buff:'work',buffMultiplier:3.1,forSale:true},
  livery_neon_lotus_a350:{name:'🪷 A350 霓虹蓮都號',category:'飛行器',price:10800000,description:'紫曜機身上綻放青藍蓮花光紋的未來旗艦；可投入航空公司全部長程航線，是高階收藏與營運機隊。',image:'aircraft/passenger/livery_collection/neon-lotus-a350.png',rarity:'限定',buff:'casino',buffMultiplier:3.2},
  livery_koi_ocean_787:{name:'🐟 787 錦鯉海洋號',category:'飛行器',price:12800000,description:'珍珠白機身描繪鈷藍海浪與金橙錦鯉，象徵平穩豐收的遠程客機；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/koi-ocean-787.png',rarity:'限定',buff:'work',buffMultiplier:3.2},
  livery_crimson_racing_777:{name:'🏁 777 緋紅競速號',category:'飛行器',price:14800000,description:'鏡面緋紅、碳纖維與金色速度線交織的寬體客機；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/crimson-racing-777.png',rarity:'限定',buff:'getaway',buffMultiplier:3.2},
  livery_jade_dragon_a330:{name:'🐉 A330 翡翠蒼龍號',category:'飛行器',price:16800000,description:'玉綠龍鱗與金雲紋覆蓋的尊榮廣體客機；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/jade-dragon-a330.png',rarity:'限定',buff:'work',buffMultiplier:3.3},
  livery_aurora_polar_787:{name:'🌌 787 極光冰原號',category:'飛行器',price:18800000,description:'銀白機身流動著極光與雪晶紋路，專為長程極地商務設計；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/aurora-polar-787.png',rarity:'限定',buff:'stamina',buffMultiplier:3.3},
  livery_sakura_express_777:{name:'🌸 777 櫻花疾行號',category:'飛行器',price:20800000,description:'櫻瓣、緋紅速度帶與冰白機身組成的特殊塗裝旗艦；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/sakura-express-777.png',rarity:'限定',buff:'work',buffMultiplier:3.4},
  livery_tropical_parrot_a350:{name:'🦜 A350 熱帶鸚鵡號',category:'飛行器',price:22800000,description:'青綠機身結合緋紅鸚鵡羽色與雨林花葉的陽光彩繪；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/tropical-parrot-a350.png',rarity:'限定',buff:'stamina',buffMultiplier:3.4},
  livery_obsidian_casino_747:{name:'♠️ 747 黑金賭城號',category:'飛行器',price:24800000,description:'黑曜機身以金色牌組花色與輪盤飾紋打造，彰顯賭城旗艦收藏；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/obsidian-casino-747.png',rarity:'限定',buff:'casino',buffMultiplier:3.5},
  livery_galaxy_whale_a380:{name:'🐋 A380 星河鯨歌號',category:'飛行器',price:26800000,description:'雙層機身描繪發光鯨群、星座與深藍銀河，是全系列最大的夢幻旗艦；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/galaxy-whale-a380.png',rarity:'限定',buff:'stamina',buffMultiplier:3.5},
  livery_rainbow_leopard_737:{name:'🌈 737 虹彩豹紋號',category:'飛行器',price:28800000,description:'石墨黑機身覆以虹彩豹紋與霓虹飾線，為高端收藏家打造的潮流噴射客機；可投入航空公司長程航線。',image:'aircraft/passenger/livery_collection/rainbow-leopard-737.png',rarity:'限定',buff:'casino',buffMultiplier:3.6}
};
const coachShopBusDefinitions=[
  {id:'coach_midnight_navy',name:'🌃 午夜藍金商務客運',price:1200000,rarity:'稀有',coachRevenueBonus:0.08,description:'深藍金線與寬敞商務座艙，適合都會至外港的夜間長途接駁。',image:'buses/shop_midnight_navy.png'},
  {id:'coach_pearl_panorama',name:'🫧 珍珠海岸全景巴士',price:2200000,rarity:'稀有',coachRevenueBonus:0.11,description:'大面積景觀窗與海岸巡航設定，為觀光與城際路線帶來更高票價。',image:'buses/shop_pearl_panorama.png'},
  {id:'coach_crimson_sleeper',name:'🛏️ 緋紅高地臥鋪客運',price:3600000,rarity:'史詩',coachRevenueBonus:0.15,description:'長程臥鋪與高地底盤兼備，專攻夜間山城與跨區客流。',image:'buses/shop_crimson_sleeper.png'},
  {id:'coach_jade_eco',name:'🌿 翡翠零碳城際巴士',price:5200000,rarity:'史詩',coachRevenueBonus:0.19,description:'高效動力與安靜客艙兼備的綠色旗艦，長途運行效率出色。',image:'buses/shop_jade_eco.png'},
  {id:'coach_silver_airport',name:'✈️ 銀翼機場特快',price:7000000,rarity:'傳說',coachRevenueBonus:0.23,description:'專屬行李艙與航班接駁規格，讓機場與都會樞紐客運更具收益。',image:'buses/shop_silver_airport.png'},
  {id:'coach_black_gold_vip',name:'♠️ 黑金賭城 VIP 雙層客運',price:9000000,rarity:'傳說',coachRevenueBonus:0.28,description:'黑金賭城塗裝、雙層休憩座艙與尊榮候車服務組成的旗艦巴士。',image:'buses/shop_black_gold_vip.png'},
  {id:'coach_coral_coast',name:'🪸 珊瑚海岸觀光客運',price:11200000,rarity:'傳說',coachRevenueBonus:0.32,description:'明亮海岸塗裝與全景座位，最適合度假專線與長途觀光團。',image:'buses/shop_coral_coast.png'},
  {id:'coach_cobalt_business',name:'💼 鈷藍都會商務快線',price:14000000,rarity:'神話',coachRevenueBonus:0.37,description:'為跨城高端商務客打造的鈷藍車隊旗艦，穩定放大客運營收。',image:'buses/shop_cobalt_business.png'},
  {id:'coach_violet_aurora',name:'🌌 紫極光夜行旗艦',price:18000000,rarity:'神話',coachRevenueBonus:0.43,description:'極光塗裝、靜音臥艙與夜行服務，適合最遠程的尊榮客運班次。',image:'buses/shop_violet_aurora.png'},
  {id:'coach_amber_desert',name:'🏜️ 琥珀沙海遠征巴士',price:25000000,rarity:'限定',coachRevenueBonus:0.50,description:'耐熱長程設定與豪華遠征內裝，專為跨境、沙漠與高收益長途線打造。',image:'buses/shop_amber_desert.png'}
];
const coachBlindBoxDefinitions=[
  {id:'coach_box_sunrise_city',name:'🌅 晨曦都會接駁巴士',price:360000,rarity:'一般',coachRevenueBonus:0.06,description:'明亮黃色塗裝的實用客運巴士，適合建立第一條都會接駁線。',image:'buses/box_sunrise_city.png',rate:18},
  {id:'coach_box_tangerine_retro',name:'🍊 橘日復古公路客運',price:520000,rarity:'一般',coachRevenueBonus:0.08,description:'復古橘色車身與舒適長椅，為公路巡航增添一點懷舊魅力。',image:'buses/box_tangerine_retro.png',rate:16},
  {id:'coach_box_sky_mountain',name:'🏔️ 天藍雪峰接駁車',price:760000,rarity:'稀有',coachRevenueBonus:0.10,description:'為山城與雪線道路打造的穩定接駁客運。',image:'buses/box_sky_mountain.png',rate:14},
  {id:'coach_box_mint_eco',name:'🍃 薄荷綠能客運',price:980000,rarity:'稀有',coachRevenueBonus:0.12,description:'綠能驅動與安靜客艙兼備，適合長時間城際營運。',image:'buses/box_mint_eco.png',rate:12},
  {id:'coach_box_graphite_night',name:'🌑 石墨夜行商務巴士',price:1300000,rarity:'稀有',coachRevenueBonus:0.15,description:'低調夜色與豪華座艙，適合承接夜間商務客運。',image:'buses/box_graphite_night.png',rate:10},
  {id:'coach_box_rose_gold',name:'🌹 玫瑰金海岸巡禮',price:2100000,rarity:'史詩',coachRevenueBonus:0.18,description:'玫瑰金車身與全景觀景窗，是海岸觀光線上的高價值收藏。',image:'buses/box_rose_gold.png',rate:9},
  {id:'coach_box_neon_cyan',name:'💠 霓虹青藍未來快線',price:3200000,rarity:'史詩',coachRevenueBonus:0.22,description:'未來感塗裝與高效動力系統，適合繁忙都會的高頻調度。',image:'buses/box_neon_cyan.png',rate:8},
  {id:'coach_box_emerald_explorer',name:'🧭 翡翠山谷探索者',price:4600000,rarity:'史詩',coachRevenueBonus:0.26,description:'雙層探索座艙與山地底盤，能穩定承接景觀長途客流。',image:'buses/box_emerald_explorer.png',rate:6},
  {id:'coach_box_crimson_racing',name:'🏁 緋紅競速觀光旗艦',price:6800000,rarity:'傳說',coachRevenueBonus:0.31,description:'賽道級外觀與長途舒適座艙的矛盾組合，是人氣觀光專線焦點。',image:'buses/box_crimson_racing.png',rate:4},
  {id:'coach_box_starlight_sleeper',name:'✨ 星河夜宿客運',price:9800000,rarity:'傳說',coachRevenueBonus:0.38,description:'星河彩繪、臥鋪套間與長程靜音服務，客運盲盒的終極收藏。',image:'buses/box_starlight_sleeper.png',rate:3}
];
for(const bus of [...coachShopBusDefinitions,...coachBlindBoxDefinitions]) {
  const {id,rate,...asset}=bus;
  assetCatalog[id]={...asset,category:'客運巴士',buff:'transport',forSale:rate===undefined,blindBox:rate!==undefined,blindBoxPack:rate===undefined?undefined:'coach'};
}
const shotgunSeries=[
  {key:'classic_pump',name:'經典泵動霰彈槍',price:65000,robber:3,police:3,image:'01-classic-pump.png'},
  {key:'tactical',name:'戰術突擊霰彈槍',price:80000,robber:4,police:4,image:'02-tactical.png'},
  {key:'sporting_double',name:'運動雙管霰彈槍',price:90000,robber:4,police:3,image:'03-sporting-double.png'},
  {key:'frontier_lever',name:'邊境槓桿霰彈槍',price:105000,robber:4,police:4,image:'04-frontier-lever.png'},
  {key:'cobalt_energy',name:'鈷藍能量霰彈槍',price:125000,robber:5,police:4,image:'05-cobalt-energy.png'},
  {key:'amethyst_arcane',name:'紫晶秘法霰彈槍',price:145000,robber:5,police:5,image:'06-amethyst-arcane.png'},
  {key:'industrial_drum',name:'工業彈鼓霰彈槍',price:165000,robber:6,police:5,image:'07-industrial-drum.png'},
  {key:'frost',name:'冰霜破陣霰彈槍',price:190000,robber:5,police:6,image:'08-frost.png'},
  {key:'volcanic',name:'火山熔核霰彈槍',price:220000,robber:6,police:6,image:'09-volcanic.png'},
  {key:'celestial',name:'天界聖光霰彈槍',price:260000,robber:7,police:7,image:'10-celestial.png'}
];
shotgunSeries.forEach((shotgun,index)=>{
  const regularId=`weapon_shotgun_${shotgun.key}`;
  const goldenId=`weapon_golden_shotgun_${shotgun.key}`;
  const regularRarity=index<3?'稀有':index<7?'史詩':index<9?'傳說':'神話';
  const goldenRarity=index<3?'傳說黃金':index<7?'神話黃金':'限定黃金';
  assetCatalog[regularId]={
    name:`💥 ${shotgun.name}`,
    category:'武器',
    price:shotgun.price,
    description:`近距離突破專用霰彈槍，搶劫火力：劫匪 +${shotgun.robber}／警方 +${shotgun.police}。每次行動消耗霰彈槍通用子彈 ×1。`,
    image:`weapons/shotguns/${shotgun.image}`,
    rarity:regularRarity,
    buff:'combat',
    unique:true,
    combatItem:true
  };
  assetCatalog[goldenId]={
    name:`🏆 黃金${shotgun.name}`,
    category:'武器',
    price:888888+(index*100000),
    description:`黃金典藏版近距離武器，兼具收藏價值與強大火力；搶劫火力：劫匪 +${Math.min(9,shotgun.robber+2)}／警方 +${Math.min(9,shotgun.police+2)}。每次行動消耗霰彈槍通用子彈 ×1。`,
    image:`weapons/golden_shotguns/golden-shotgun-${String(index+1).padStart(2,'0')}.png`,
    rarity:goldenRarity,
    buff:'combat',
    unique:true,
    combatItem:true
  };
});
const luxuryPixelSupercarNames=[
  '黎明赤曜','藍焰幻影','黑曜夜翼','白銀流星','極光紫電','翡翠暴風',
  '黃金獵鷹','海神藍鯊','赤紅毒蠍','冰川銀狐','暗夜雷神','琥珀狂潮',
  '霓虹魅影','星河箭矢','沙漠風暴','熔岩獵獸','極地白狼','午夜幽靈',
  '電光藍龍','紫晶飛刃','鈦銀聖騎','赤焰鳳凰','黑金帝王','蒼穹戰隼',
  '量子疾風','天際曙光','星環獵手','月蝕幻獸','時空霸主','終焉天啟'
];
const luxuryPixelSupercarIds=luxuryPixelSupercarNames.map((_,index)=>`luxury_pixel_supercar_${String(index+1).padStart(2,'0')}`);
const luxuryPixelSupercarBuffs=['getaway','casino','stamina','discount','work'];
luxuryPixelSupercarIds.forEach((assetId,index)=>{
  const number=String(index+1).padStart(2,'0');
  const rarity=index<12?'史詩':index<24?'傳說':index<29?'神話':'限定神話';
  assetCatalog[assetId]={
    name:`🏎️ ${luxuryPixelSupercarNames[index]}｜典藏 #${number}`,
    category:'汽車',
    price:1200000+(index*175000),
    description:`頂級豪華超跑盲盒限定的像素風珍稀超跑，編號 #${number}；無法直接購買，只能由盲盒抽取並永久收藏。`,
    image:`blindbox/luxury_supercars/rare-pixel-supercar-${number}.png`,
    rarity,
    buff:luxuryPixelSupercarBuffs[index%luxuryPixelSupercarBuffs.length],
    buffMultiplier:1.5+(Math.floor(index/6)*0.25),
    forSale:false,
    blindBox:true,
    blindBoxPack:'supercar'
  };
});
const legacyAuctionLimitedVehicleDefinitions=[
  {id:'auction_vehicle_crimson_comet',name:'🏎️ 緋紅彗星｜競標特仕版',category:'汽車',price:4200000,image:'blindbox/luxury_supercars/rare-pixel-supercar-01.png',rarity:'傳說',buff:'getaway',buffMultiplier:2.8,description:'以轉子戰魂為基底打造的限量競標特仕版，只有系統拍賣輪替才有機會收藏。'},
  {id:'auction_vehicle_obsidian_m7',name:'🏁 黑曜 M7｜競標特仕版',category:'汽車',price:5600000,image:'blindbox/luxury_supercars/rare-pixel-supercar-02.png',rarity:'傳說',buff:'getaway',buffMultiplier:2.5,description:'黑曜夜色與高性能豪華房車的限量聯名款，適合高端收藏家。'},
  {id:'auction_vehicle_sapphire_nismo',name:'💙 藍寶石 Nismo｜競標特仕版',category:'汽車',price:6800000,image:'blindbox/luxury_supercars/rare-pixel-supercar-03.png',rarity:'神話',buff:'getaway',buffMultiplier:3.1,description:'四輪驅動與賽道空力全面強化的限量性能座駕。'},
  {id:'auction_vehicle_ember_nsx',name:'🔥 餘燼 NSX｜競標特仕版',category:'汽車',price:5200000,image:'blindbox/luxury_supercars/rare-pixel-supercar-04.png',rarity:'傳說',buff:'casino',buffMultiplier:2.7,description:'中置引擎與赤焰車身交織出的限量收藏，為賭場之夜帶來好運。'},
  {id:'auction_vehicle_royal_bentley',name:'👑 皇家 Bentley｜競標特仕版',category:'汽車',price:7800000,image:'blindbox/luxury_supercars/rare-pixel-supercar-05.png',rarity:'神話',buff:'work',buffMultiplier:2.8,description:'英倫手工豪華房車的限量皇家規格，象徵頂級商務地位。'},
  {id:'auction_vehicle_aurora_phantom',name:'🌌 極光 Phantom｜競標特仕版',category:'汽車',price:9800000,image:'blindbox/luxury_supercars/rare-pixel-supercar-06.png',rarity:'限定',buff:'stamina',buffMultiplier:3.2,description:'極光內裝與靜謐後座打造的限量旗艦，讓長途行動後依然保持體力。'},
  {id:'auction_vehicle_jade_century',name:'🦅 翡翠 Century｜競標特仕版',category:'汽車',price:6400000,image:'blindbox/luxury_supercars/rare-pixel-supercar-07.png',rarity:'神話',buff:'discount',buffMultiplier:2.6,description:'低調御用旗艦的翡翠限定塗裝，提供珍稀的採購禮遇。'},
  {id:'auction_vehicle_violet_maybach',name:'💜 紫晶 Maybach｜競標特仕版',category:'汽車',price:8800000,image:'blindbox/luxury_supercars/rare-pixel-supercar-08.png',rarity:'限定',buff:'casino',buffMultiplier:3.3,description:'紫晶車艙與總裁級禮遇組成的限量移動行宮。'},
  {id:'auction_vehicle_midnight_gr86',name:'🌙 午夜 GR86｜競標特仕版',category:'汽車',price:4600000,image:'blindbox/luxury_supercars/rare-pixel-supercar-09.png',rarity:'傳說',buff:'getaway',buffMultiplier:2.9,description:'蒼藍落日典藏的午夜競標版，售罄後不再進入一般商城。'},
  {id:'auction_vehicle_copper_supra',name:'🐉 銅焰 Supra｜競標特仕版',category:'汽車',price:7200000,image:'blindbox/luxury_supercars/rare-pixel-supercar-10.png',rarity:'神話',buff:'getaway',buffMultiplier:3.4,description:'2JZ 渦輪傳奇搭配銅焰寬體套件的限量街頭王者。'},
  {id:'auction_vehicle_copper_hauler',name:'🟠 銅峽谷重載車｜競標特仕版',category:'卡車',price:3600000,image:'trucks/copper_canyon_hauler.png',rarity:'傳說',buff:'freight',truckRevenueBonus:0.38,description:'沙漠長途貨運專用的限量重卡，競標得標後可投入貨運事業。'},
  {id:'auction_vehicle_azure_coldchain',name:'🔵 藍潮冷鏈王｜競標特仕版',category:'卡車',price:5200000,image:'trucks/azure_tide_refrigerated.png',rarity:'傳說',buff:'freight',truckRevenueBonus:0.45,description:'港區冷鏈專用限量車組，能提升貨運事業收益。'},
  {id:'auction_vehicle_crimson_climber',name:'🔴 赤紅攀登者｜競標特仕版',category:'卡車',price:7600000,image:'trucks/crimson_mountain_climber.png',rarity:'神話',buff:'freight',truckRevenueBonus:0.52,description:'征服雪山與陡坡的限量六輪越野貨卡。'},
  {id:'auction_vehicle_silver_frost',name:'❄️ 銀霜快運｜競標特仕版',category:'卡車',price:9800000,image:'trucks/silver_frost_express.png',rarity:'神話',buff:'freight',truckRevenueBonus:0.58,description:'極寒環境仍能準時交付的限量冷凍快運車。'},
  {id:'auction_vehicle_obsidian_titan',name:'🖤 黑曜泰坦｜競標特仕版',category:'卡車',price:14800000,image:'trucks/obsidian_titan_transporter.png',rarity:'限定',buff:'freight',truckRevenueBonus:0.68,description:'多軸重型運輸平台的限量旗艦，專攻超大型跨境物流。'},
  {id:'auction_vehicle_starlight_longhaul',name:'✨ 星光長運車｜競標特仕版',category:'卡車',price:18800000,image:'trucks/starlight_silver_longhaul.png',rarity:'限定',buff:'freight',truckRevenueBonus:0.75,description:'自動駕駛與超長程貨艙兼備的限量終極物流車。'},
  {id:'auction_vehicle_bage_blackgold',name:'🐦‍⬛ BAGE 黑金猛禽｜競標特仕版',category:'卡車',price:24800000,image:'trucks/bage_blackgold_rival.png',rarity:'限定',buff:'freight',truckRevenueBonus:0.82,description:'黑金猛禽漫畫塗裝的限量競標版，可投入物流貨運並永久收藏。'},
  {id:'auction_vehicle_neon_nuclear_bike',name:'🌈 霓虹核能戰駒｜競標特仕版',category:'機車',price:2800000,image:'motorcycles/neon_nuclear.png',rarity:'神話',buff:'getaway',buffMultiplier:2.5,description:'賽博龐克發光核心與限量競標塗裝結合的未來機車。'},
  {id:'auction_vehicle_shadow_hoverbike',name:'🚀 幽影噴射飛車｜競標特仕版',category:'機車',price:6400000,image:'motorcycles/shadow_hoverbike.png',rarity:'限定',buff:'getaway',buffMultiplier:3.6,description:'具備短距離懸浮能力的限量噴射座駕，競標得標後永久入庫。'},
  {id:'auction_vehicle_platinum_tourer',name:'🏍️ 白金陸上郵輪｜競標特仕版',category:'機車',price:4200000,image:'motorcycles/platinum_tourer.png',rarity:'神話',buff:'stamina',buffMultiplier:2.9,description:'大型風鏡、豪華後座與白金塗裝組成的限量旅行車。'}
];
const auctionLimitedVehicleDefinitions=[
  {id:'auction_2026_night_falcon_gt',name:'🌑 夜隼 GT｜霓虹邊境典藏',category:'汽車',price:6400000,image:'auction/neon_frontier/night_falcon_gt.png',rarity:'限定',buff:'getaway',buffMultiplier:3.2,auctionSeries:'霓虹邊境典藏',description:'黑曜車體、香檳金空力套件與青色底盤光構成的原創旗艦跑車；只在本期系統拍賣釋出。'},
  {id:'auction_2026_aurora_sovereign',name:'🌌 極光 Sovereign｜霓虹邊境典藏',category:'汽車',price:8800000,image:'auction/neon_frontier/aurora_sovereign.png',rarity:'限定',buff:'work',buffMultiplier:3.0,auctionSeries:'霓虹邊境典藏',description:'珍珠白長軸電動旅行車搭配極光玻璃座艙，是兼具商務效率與典藏價值的原創座駕。'},
  {id:'auction_2026_tidebreaker_coldchain',name:'🌊 破浪冷鏈王｜霓虹邊境典藏',category:'卡車',price:7800000,image:'auction/neon_frontier/tidebreaker_coldchain.png',rarity:'限定',buff:'freight',truckRevenueBonus:0.60,auctionSeries:'霓虹邊境典藏',description:'深海藍冷鏈重卡以高效恆溫貨艙守住高價貨物，可投入物流貨運並提升營運收益。'},
  {id:'auction_2026_amber_titan',name:'🟧 琥珀泰坦｜霓虹邊境典藏',category:'卡車',price:12000000,image:'auction/neon_frontier/amber_titan.png',rarity:'限定',buff:'freight',truckRevenueBonus:0.72,auctionSeries:'霓虹邊境典藏',description:'八輪重裝運輸平台採用琥珀裝甲與模組化貨艙，是本期最高階的物流旗艦。'},
  {id:'auction_2026_scarlet_meteor',name:'☄️ 緋紅流星｜霓虹邊境典藏',category:'機車',price:4200000,image:'auction/neon_frontier/scarlet_meteor.png',rarity:'神話',buff:'getaway',buffMultiplier:3.0,auctionSeries:'霓虹邊境典藏',description:'以渦輪核心與緋紅流線整流罩打造的原創性能機車，為高速行動提供可靠優勢。'},
  {id:'auction_2026_moonshadow_voyager',name:'🌙 月影 Voyager｜霓虹邊境典藏',category:'機車',price:5800000,image:'auction/neon_frontier/moonshadow_voyager.png',rarity:'限定',buff:'stamina',buffMultiplier:3.1,auctionSeries:'霓虹邊境典藏',description:'珍珠銀豪華旅行機車配備月紫風鏡與舒適行李系統，專為長途續航與收藏設計。'},
  {id:'auction_transport_gt3rs_limited',name:'🏁 GT3 RS 賽道典藏',category:'汽車',price:4200000,image:'blindbox/luxury_supercars/rare-pixel-supercar-01.png',rarity:'限時傳說',buff:'getaway',buffMultiplier:2.8,auctionSeries:'交通工具典藏',description:'賽道空力與高轉引擎兼備的限量收藏車，適合高速撤離與車庫展示。'},
  {id:'auction_transport_ferrari_roma',name:'🔥 羅馬赤曜 GT',category:'汽車',price:5500000,image:'blindbox/luxury_supercars/rare-pixel-supercar-02.png',rarity:'限時神話',buff:'casino',buffMultiplier:2.6,auctionSeries:'交通工具典藏',description:'義式 V8 GT 的赤曜特仕版，優雅外型與賭場派彩增益一次收藏。'},
  {id:'auction_transport_mclaren_720s',name:'🌌 720S 星夜超跑',category:'汽車',price:6200000,image:'blindbox/luxury_supercars/rare-pixel-supercar-03.png',rarity:'限時神話',buff:'work',buffMultiplier:2.4,auctionSeries:'交通工具典藏',description:'輕量化碳纖維車體與雙渦輪動力，為高階玩家打造的稀有競速資產。'},
  {id:'auction_transport_lexus_lfa',name:'🎼 LFA 聲浪典藏',category:'汽車',price:4800000,image:'blindbox/luxury_supercars/rare-pixel-supercar-04.png',rarity:'限時傳說',buff:'stamina',buffMultiplier:2.2,auctionSeries:'交通工具典藏',description:'自然進氣 V10 聲浪與手工座艙的收藏級房車，長途巡航可提升休息品質。'},
  {id:'auction_transport_gr86_track',name:'🌅 GR86 蒼藍賽道版',category:'汽車',price:3888888,image:'blindbox/luxury_supercars/rare-pixel-supercar-05.png',rarity:'限時神話',buff:'getaway',buffMultiplier:3.2,auctionSeries:'交通工具典藏',description:'蒼藍像素塗裝的賽道限定 GR86，僅能透過系統拍賣取得。'},
  {id:'auction_transport_ocean_majesty',name:'🛳️ Ocean Majesty 皇家郵輪',category:'郵輪',price:7500000,image:'ships/luxury_cruise.jpg',rarity:'限時傳說',buff:'casino',buffMultiplier:2.8,auctionSeries:'交通工具典藏',description:'擁有宴會廳、劇院與私人直升機坪的海上宮殿，適合打造海上賭場。'},
  {id:'auction_transport_ghost_galleon',name:'🏴‍☠️ 幽影海盜帆船',category:'郵輪',price:8500000,image:'ships/ghost_pirate_ship.jpg',rarity:'限時神話',buff:'getaway',buffMultiplier:3.4,auctionSeries:'交通工具典藏',description:'只在濃霧中現身的傳奇帆船，幽綠鬼火與古老船艙是收藏家夢寐以求的資產。'},
  {id:'auction_transport_seabreeze_sub',name:'🌊 SeaBreeze 深海行宮',category:'郵輪',price:10000000,image:'ships/luxury_submarine.jpg',rarity:'限時神話',buff:'stamina',buffMultiplier:3.0,auctionSeries:'交通工具典藏',description:'全景觀景艙、深海餐廳與聲納系統打造的豪華潛水艇，提供頂級休息環境。'},
  {id:'auction_transport_going_merry',name:'☠️ Going Merry 傳奇航海版',category:'郵輪',price:9000000,image:'ships/going_merry.jpg',rarity:'限時神話',buff:'getaway',buffMultiplier:3.8,auctionSeries:'交通工具典藏',description:'承載冒險傳說的羊首船艏海賊船，拍賣限定航海版，永久保留收藏資格。'},
  {id:'auction_transport_silver_catamaran',name:'🛥️ 銀潮雙體遊艇',category:'郵輪',price:6800000,image:'ships/luxury_cruise.jpg',rarity:'限時傳說',buff:'discount',buffMultiplier:2.3,auctionSeries:'交通工具典藏',description:'高穩定雙體結構與黑銀內裝的私人遊艇，適合舉辦高端海上派對。'},
  {id:'auction_transport_boeing_747_vip',name:'✈️ Boeing 747 VIP 空中皇宮',category:'飛行器',price:18000000,image:'aircraft/passenger/boeing_747_400.png',rarity:'限時神話',buff:'work',buffMultiplier:3.0,auctionSeries:'交通工具典藏',description:'四引擎 VIP 客機，配備私人套房與會議艙，可經營最高級跨洲航線。'},
  {id:'auction_transport_airbus_a380_vip',name:'🏙️ Airbus A380 空中城堡 VIP',category:'飛行器',price:25000000,image:'aircraft/passenger/airbus_a380_800.png',rarity:'限時神話',buff:'stamina',buffMultiplier:3.4,auctionSeries:'交通工具典藏',description:'雙層客艙的空中城堡，提供頂級體力與長途航線收益加成。'},
  {id:'auction_transport_boeing_777_global',name:'🌏 Boeing 777 寰宇旗艦',category:'飛行器',price:22000000,image:'aircraft/passenger/boeing_777_300er.png',rarity:'限時神話',buff:'work',buffMultiplier:3.3,auctionSeries:'交通工具典藏',description:'超長航程與高載客量兼備的全球航線旗艦，適合擴張航空版圖。'},
  {id:'auction_transport_midnight_dreamliner',name:'🌑 787 夢幻夜航黑曜版',category:'飛行器',price:28000000,image:'aircraft/passenger/three_airliners/boeing_787_9_midnight_side.png',rarity:'限時神話',buff:'discount',buffMultiplier:3.0,auctionSeries:'交通工具典藏',description:'全黑低調塗裝的夢幻客機，跨洲航線與高級商城折扣兼具。'},
  {id:'auction_transport_apache_black_ops',name:'🦅 Apache 黑鷹特勤版',category:'飛行器',price:15000000,image:'aircraft/ah64e_apache.png',rarity:'限時傳說',buff:'getaway',buffMultiplier:3.6,auctionSeries:'交通工具典藏',description:'全天候重型戰術直升機，為高風險撤離與停機坪收藏而生。'},
  {id:'auction_transport_duskline_gt_jpeg',name:'🌅 Duskline GT 綠洲暮光版',category:'汽車',price:7400000,image:'auction/transport/jpeg/veloce_track_06.jpg',rarity:'限時神話',buff:'casino',buffMultiplier:3.3,auctionSeries:'交通工具典藏 II',description:'青綠長車頭、雙圓頭燈與銅色輪圈構成的原創暮光 GT，兼具賭場活動加成與收藏價值。'},
  {id:'auction_transport_basalt_6x6_jpeg',name:'⛰️ Basalt 6x6 火山遠征版',category:'汽車',price:9600000,image:'auction/transport/jpeg/veloce_track_07.jpg',rarity:'限時神話',buff:'getaway',buffMultiplier:3.8,auctionSeries:'交通工具典藏 II',description:'三軸越野底盤、裝甲化車艙與遠征物資架打造的原創火山探險車。'},
  {id:'auction_transport_lumen_estate_jpeg',name:'⚡ Lumen Estate 電光旅行版',category:'汽車',price:8800000,image:'auction/transport/jpeg/veloce_track_08.jpg',rarity:'限時神話',buff:'work',buffMultiplier:3.5,auctionSeries:'交通工具典藏 II',description:'珍珠白電動旅行車以貫穿光條、玻璃車頂與雨夜霓虹反射呈現未來商務美學。'},
  {id:'auction_transport_noir_regent_jpeg',name:'👑 Noir Regent 黑金禮賓版',category:'汽車',price:13800000,image:'auction/transport/jpeg/veloce_track_09.jpg',rarity:'限時神話',buff:'discount',buffMultiplier:3.8,auctionSeries:'交通工具典藏 II',description:'黑金裝甲禮賓車以裝飾藝術線條與月光賭城場景打造，專屬高額資產收藏家。'},
  {id:'auction_transport_alpine_comet_jpeg',name:'❄️ Alpine Comet 雪嶺拉力版',category:'汽車',price:5800000,image:'auction/transport/jpeg/veloce_track_10.jpg',rarity:'限時傳說',buff:'getaway',buffMultiplier:3.5,auctionSeries:'交通工具典藏 II',description:'橙白幾何彩繪、加裝拉力燈與雪地胎的原創短軸距掀背車，專攻山道撤離。'},
  {id:'auction_transport_azure_catamaran_jpeg',name:'🌊 Azure 雙體巡航艇',category:'郵輪',price:7600000,image:'auction/transport/jpeg/azure_catamaran.jpg',rarity:'限時傳說',buff:'stamina',buffMultiplier:3.0,auctionSeries:'交通工具典藏 II',description:'寬敞雙體甲板與穩定巡航性能，適合經營海上航線與私人派對。'},
  {id:'auction_transport_coral_ferry_jpeg',name:'🪸 Coral 珊瑚灣渡輪',category:'郵輪',price:6400000,image:'auction/transport/jpeg/coral_ferry.jpg',rarity:'限時傳說',buff:'work',buffMultiplier:2.7,auctionSeries:'交通工具典藏 II',description:'高載客量渡輪搭配珊瑚塗裝，能為海運事業提供可靠的營運加成。'},
  {id:'auction_transport_golden_riverbarge_jpeg',name:'🟨 Golden River 黃金駁船',category:'郵輪',price:5900000,image:'auction/transport/jpeg/golden_riverbarge.jpg',rarity:'限時傳說',buff:'work',buffMultiplier:2.9,auctionSeries:'交通工具典藏 II',description:'重載貨艙與黃金船身的內河旗艦，可投入水運事業並提升營運效率。'},
  {id:'auction_transport_jade_expedition_jpeg',name:'🟢 Jade Expedition 翡翠探險船',category:'郵輪',price:9200000,image:'auction/transport/jpeg/jade_expedition.jpg',rarity:'限時神話',buff:'getaway',buffMultiplier:3.3,auctionSeries:'交通工具典藏 II',description:'配備觀景艙與遠洋探險設備的翡翠探險船，兼具遠行能力與收藏價值。'},
  {id:'auction_transport_obsidian_icebreaker_jpeg',name:'🧊 Obsidian 玄武破冰艦',category:'郵輪',price:11000000,image:'auction/transport/jpeg/obsidian_icebreaker.jpg',rarity:'限時神話',buff:'stamina',buffMultiplier:3.7,auctionSeries:'交通工具典藏 II',description:'玄武黑裝甲與重型破冰艦艏，可穿越極地航線並提供頂級續航增益。'},
  {id:'auction_transport_aurora_polar_787_jpeg',name:'🌌 Aurora Polar 787 極光客機',category:'飛行器',price:26000000,image:'auction/transport/jpeg/aurora_polar_787.jpg',rarity:'限時神話',buff:'work',buffMultiplier:3.8,auctionSeries:'交通工具典藏 II',description:'極光彩繪的夢幻客機，適合經營高端極地航線與企業包機。'},
  {id:'auction_transport_crimson_racing_777_jpeg',name:'🏎️ Crimson Racing 777 紅線旗艦',category:'飛行器',price:24000000,image:'auction/transport/jpeg/crimson_racing_777.jpg',rarity:'限時神話',buff:'getaway',buffMultiplier:3.9,auctionSeries:'交通工具典藏 II',description:'競速紅塗裝與超長航程兼備的旗艦客機，適合跨洲快速調度。'},
  {id:'auction_transport_galaxy_whale_a380_jpeg',name:'🐋 Galaxy Whale A380 星鯨空中城',category:'飛行器',price:32000000,image:'auction/transport/jpeg/galaxy_whale_a380.jpg',rarity:'限時神話',buff:'stamina',buffMultiplier:4.2,auctionSeries:'交通工具典藏 II',description:'星鯨主題雙層客艙與豪華休息區，提供全系列最高的長途續航加成。'},
  {id:'auction_transport_jade_dragon_a330_jpeg',name:'🐉 Jade Dragon A330 翡翠龍航線版',category:'飛行器',price:21000000,image:'auction/transport/jpeg/jade_dragon_a330.jpg',rarity:'限時傳說',buff:'casino',buffMultiplier:3.4,auctionSeries:'交通工具典藏 II',description:'翡翠龍塗裝的中長程客機，為跨區航線與賭場品牌活動增添收藏亮點。'},
  {id:'auction_transport_koi_ocean_787_jpeg',name:'🎏 Koi Ocean 787 錦鯉海洋版',category:'飛行器',price:23000000,image:'auction/transport/jpeg/koi_ocean_787.jpg',rarity:'限時傳說',buff:'discount',buffMultiplier:3.2,auctionSeries:'交通工具典藏 II',description:'錦鯉與海洋主題彩繪的寬體客機，提供高級商城折扣與航線收藏價值。'}
];
const currentAuctionSeries='交通工具典藏 II';
const activeAuctionLimitedVehicleDefinitions=auctionLimitedVehicleDefinitions.filter(vehicle=>vehicle.auctionSeries===currentAuctionSeries);
const retiredAuctionLimitedVehicleIds=auctionLimitedVehicleDefinitions.filter(vehicle=>vehicle.auctionSeries!==currentAuctionSeries).map(vehicle=>vehicle.id);
const allAuctionLimitedVehicleDefinitions=[...legacyAuctionLimitedVehicleDefinitions,...auctionLimitedVehicleDefinitions];
const auctionLimitedVehicleIds=activeAuctionLimitedVehicleDefinitions.map(vehicle=>vehicle.id);
const auctionLimitedTruckIds=allAuctionLimitedVehicleDefinitions.filter(vehicle=>vehicle.category==='卡車').map(vehicle=>vehicle.id);
for(const vehicle of allAuctionLimitedVehicleDefinitions) {
  assetCatalog[vehicle.id]={...vehicle,forSale:false,auctionOnly:true};
}
function assetIsForSale(asset,now=Date.now()) {
  if(!asset||asset.forSale===false) return false;
  if(asset.saleStartsAt&&now<asset.saleStartsAt) return false;
  if(asset.saleEndsAt&&now>asset.saleEndsAt) return false;
  return true;
}
function assetSaleWindowText(asset) {
  if(!asset?.saleEndsAt) return '';
  const timestamp=Math.floor(asset.saleEndsAt/1000);
  return `\n⏳ 限時販售至：<t:${timestamp}:F>（<t:${timestamp}:R>）`;
}
const rentalSuiteVariants={
  standard:{name:'舒適日租套房',description:'採光明亮、生活機能齊全的簡約套房。',image:'properties/daily_rental_suite.jpg',assetId:'daily_rental_suite'},
  investor:{name:'投資人療癒套房',description:'配有看盤專區，適合整理財務與重新出發。',image:'properties/investor_rental_suite.jpg',assetId:'daily_rental_suite'},
  gaming:{name:'電競玩家專屬套房',description:'高速網路、三螢幕設備與沉浸式 RGB 電競空間。',image:'properties/gaming_rental_suite.jpg',assetId:'daily_rental_suite'},
  budget:{name:'窮鬼日租房｜800 金幣',description:'乾淨基本、經濟實惠；租用增益為標準房型的一半。',image:'properties/poor_daily_rental_suite.jpg',assetId:'poor_daily_rental_suite'},
  haunted:{name:'猛鬼套房｜免費',description:'免費入住；隨機獲得一項大量增益或減益，效果固定 24 小時且無法重抽。',image:'properties/haunted_suite.jpg',assetId:'haunted_daily_suite'}
};
const blindBoxRegularIds=['blind_mazda3','blind_yaris','blind_galant','blind_accord','blind_silvia_s13','blind_rx7_fd','blind_rx7_fc','blind_mirage','blind_corolla_city','blind_s2000','blind_240z'];
const blindBoxHiddenRates={toyota_supra_mk4:0.5,blind_totoro_catbus:0.5,blind_corolla:1};
const blindBoxHiddenIds=Object.keys(blindBoxHiddenRates);
const blindBoxAllIds=[...blindBoxRegularIds,...blindBoxHiddenIds];
const fordBlindBoxRates={ford_focus:18,ford_explorer:14,ford_f150_raptor:14,ford_focus_rs:13,ford_mustang_gt:12,ford_shelby_gt500:10,ford_gt_2017:7,ford_gt_heritage:6,ford_fiesta_rally:5,ford_mustang_1964_hidden:1};
const fordBlindBoxIds=Object.keys(fordBlindBoxRates);
const fordBlindBoxHiddenIds=fordBlindBoxIds.filter(assetId=>assetCatalog[assetId]?.hiddenInPack);
const cityBlindBoxRates={blind_mirage:25,blind_yaris:23,blind_corolla_city:22,blind_mazda3:18,blind_accord:10,blind_galant:2};
const streetBlindBoxRates={blind_silvia_s13:25,blind_galant:20,blind_rx7_fc:18,blind_s2000:15,blind_240z:12,blind_rx7_fd:8,blind_corolla:2};
const jdmBlindBoxRates={blind_corolla_city:18,blind_yaris:16,blind_accord:15,blind_mazda3:15,blind_galant:12,blind_silvia_s13:10,blind_rx7_fc:6,blind_s2000:4,blind_rx7_fd:2,blind_corolla:1,toyota_supra_mk4:1};
const luxuryBlindBoxRates={sedan:35,luxury_bmw_m7:25,midnight_m8:18,luxury_century:12,luxury_maybach:7,luxury_rolls_royce:3};
const supercarBlindBoxRates={
  dakar_911:5,
  neon_918:4.5,
  silver_r34:4,
  alpine_legend:3.5,
  azure_hypercar:2.5,
  crimson_bull:2,
  night_reaper:1.5,
  orbital_silver:1,
  orbital_silver_omega:1,
  ...Object.fromEntries(luxuryPixelSupercarIds.map(assetId=>[assetId,2.5]))
};
const blindBoxPacks={
  standard:{name:'綜合汽車盲盒',shortName:'綜合車包',price:10000,stamina:3,ids:blindBoxAllIds,hiddenIds:blindBoxHiddenIds,preview:'blindbox/standard_pack_preview.png',openingAnimation:'blindbox/standard_pack_opening.gif',openingDuration:3000,color:0x7E57C2,description:'入門綜合獎池，可抽到日常代步、經典跑車與三輛隱藏車。'},
  ford:{name:'福特汽車盲盒',shortName:'福特車包',price:10000,stamina:3,ids:fordBlindBoxIds,rates:fordBlindBoxRates,hiddenIds:fordBlindBoxHiddenIds,preview:'blindbox/ford/ford_pack_preview.jpg',color:0x1565C0,description:'福特品牌限定獎池，包含性能鋼砲、肌肉車、皮卡與傳說隱藏初代野馬。'},
  city:{name:'都會通勤汽車盲盒',shortName:'都會通勤包',price:6000,stamina:2,ids:Object.keys(cityBlindBoxRates),rates:cityBlindBoxRates,hiddenIds:[],preview:'blindbox/mirage.jpg',color:0x26A69A,description:'低價實用型獎池，以工作、折扣與體力增益的城市代步車為主。'},
  street:{name:'街頭競速汽車盲盒',shortName:'街頭競速包',price:15000,stamina:4,ids:Object.keys(streetBlindBoxRates),rates:streetBlindBoxRates,hiddenIds:['blind_corolla'],preview:'blindbox/silvia_s13.jpg',color:0xE53935,description:'後驅、轉子與高轉跑車齊聚，適合追求搶劫撤離與競速收藏的玩家。'},
  jdm:{name:'JDM 經典汽車盲盒',shortName:'JDM 經典包',price:25000,stamina:5,ids:Object.keys(jdmBlindBoxRates),rates:jdmBlindBoxRates,hiddenIds:['blind_corolla','toyota_supra_mk4'],preview:'blindbox/rx7_fd.jpg',color:0xF5B942,description:'日本經典車系精選獎池，藏有 AE86 與 Toyota Supra MK4 兩輛傳說級收藏。'},
  luxury:{name:'豪華旗艦汽車盲盒',shortName:'豪華旗艦包',price:75000,stamina:6,ids:Object.keys(luxuryBlindBoxRates),rates:luxuryBlindBoxRates,hiddenIds:[],preview:'vehicles/luxury_rolls_royce_phantom.jpg',color:0xD4AF37,description:'豪華房車與高性能 GT 獎池，集中提供休息、工作、折扣與賭場增益。'},
  supercar:{name:'頂級豪華超跑盲盒',shortName:'頂級豪華超跑包',price:200000,stamina:10,ids:Object.keys(supercarBlindBoxRates),rates:supercarBlindBoxRates,hiddenIds:['orbital_silver_omega'],preview:'blindbox/luxury_supercars/rare-pixel-supercar-01.png',color:0x9C27B0,description:'收錄 30 輛全新像素風豪華超跑與原有神話車款，並藏有 1% 星環銀翼 Ω。'}
};
const blindBoxPackHiddenIds=packId=>blindBoxPacks[packId]?.hiddenIds||[];
const blindBoxPackPublicIds=packId=>{
  const pack=blindBoxPacks[packId]||blindBoxPacks.standard,hiddenIds=new Set(blindBoxPackHiddenIds(packId));
  return pack.ids.filter(assetId=>!hiddenIds.has(assetId));
};
const blindBoxPackChoices=Object.entries(blindBoxPacks).map(([value,pack])=>({
  name:`${pack.shortName}｜${pack.price.toLocaleString('en-US')} 金幣`,
  value
}));
const blindBoxPackHiddenRate=packId=>{
  const pack=blindBoxPacks[packId]||blindBoxPacks.standard;
  return blindBoxPackHiddenIds(packId).reduce((total,assetId)=>total+(pack.rates?.[assetId]??blindBoxHiddenRates[assetId]??0),0);
};
const blindBoxChanceLabel=(assetId,packId='standard')=>{
  const pack=blindBoxPacks[packId]||blindBoxPacks.standard;
  if(pack.rates) return `每盒 ${pack.rates[assetId]||0}%`;
  return blindBoxHiddenRates[assetId]!==undefined?`每盒 ${blindBoxHiddenRates[assetId]}%`:'普通獎池隨機抽取';
};
function drawBlindBoxAssetId(packId='standard') {
  const pack=blindBoxPacks[packId]||blindBoxPacks.standard;
  if(pack.rates) {
    const roll=Math.random()*100;
    let cumulative=0;
    for(const assetId of pack.ids) {
      cumulative+=pack.rates[assetId]||0;
      if(roll<cumulative) return assetId;
    }
    return pack.ids.at(-1);
  }
  const roll=Math.random()*100;
  if(roll<blindBoxHiddenRates.toyota_supra_mk4) return 'toyota_supra_mk4';
  if(roll<blindBoxHiddenRates.toyota_supra_mk4+blindBoxHiddenRates.blind_totoro_catbus) return 'blind_totoro_catbus';
  if(roll<blindBoxHiddenRates.toyota_supra_mk4+blindBoxHiddenRates.blind_totoro_catbus+blindBoxHiddenRates.blind_corolla) return 'blind_corolla';
  return blindBoxRegularIds[Math.floor(Math.random()*blindBoxRegularIds.length)];
}
const LUCKY_WHEEL_FREE_SPINS=5;
const LUCKY_WHEEL_MAX_SPINS=25;
const LUCKY_WHEEL_PAID_SPIN_PRICE=100000;
const LUCKY_WHEEL_JACKPOT_RATE=8;
const LUCKY_WHEEL_TOTAL_WIN_RATE=75;
const LUCKY_WHEEL_CYCLE_DAYS=3;
const LUCKY_WHEEL_CYCLE_EPOCH='2026-08-27';
const wheelGrandPrizeNames=[
  '紅牛 F1 斯帕戰駒','Mercedes-AMG GT 夜行版','Mercedes-AMG ONE 星艦','Aston Martin DB10 特務座駕',
  'Porsche 911 Dakar 沙漠征服者','Toyota Wish 都會巡航','BMW F40 M 夜戰版','Audi RS3 霓虹猛獸',
  ...Array.from({length:23},(_,index)=>`神秘車庫典藏 #${String(index+9).padStart(2,'0')}`),
  ...Array.from({length:10},(_,index)=>`像素超跑典藏 #${String(10-index).padStart(2,'0')}`)
];
const wheelGrandPrizeIds=wheelGrandPrizeNames.map((name,index)=>{
  const number=String(index+1).padStart(2,'0'),id=`weekly_mystery_${number}`;
  assetCatalog[id]={
    name:`🎁 ${name}`,category:'汽車',price:3000000+index*50000,
    description:'幸運輪盤每 3 天輪替的隱藏車輛，只能透過最大獎取得，永久增益為商城車輛的 2 倍。',
    image:`wheel_pool/wheel_${number}.png`,rarity:'三日隱藏',
    buff:['getaway','casino','stamina','work','discount'][index%5],forSale:false,wheelPrize:true
  };
  return id;
});
const assetCategories=['房地產','碼頭','郵輪','汽車','機車','飛行器','列車','客運巴士','卡車','收藏品','武器','彈藥'];
const COACH_BLIND_BOX_SINGLE_PRICE=150000;
const SHIPPING_BLIND_BOX_SINGLE_PRICE=350000;
const coachShopBusIds=coachShopBusDefinitions.map(bus=>bus.id);
const coachBlindBoxRates=Object.fromEntries(coachBlindBoxDefinitions.map(bus=>[bus.id,bus.rate]));
const coachBlindBoxIds=Object.keys(coachBlindBoxRates);
const coachAssetIds=[...coachShopBusIds,...coachBlindBoxIds];
const shippingShopAssetIds=['ship_azure_catamaran','ship_coral_ferry','ship_jade_expedition','ship_golden_riverbarge','ship_obsidian_icebreaker'];
const shippingBlindBoxRates={
  ship_box_seaglass_skiff:18,
  ship_box_sunset_hydrofoil:16,
  ship_box_moonlit_junk:14,
  ship_box_amber_diver:12,
  ship_box_neon_tide_runner:10,
  ship_box_royal_paddle:9,
  ship_box_coral_glass_yacht:8,
  ship_box_aurora_trawler:6,
  ship_box_crimson_phoenix_cruise:4,
  ship_box_starlight_leviathan:3
};
const shippingBlindBoxIds=Object.keys(shippingBlindBoxRates);
const AIRLINE_REGISTRATION_FEE=500000;
const AIRLINE_COMPLETION_CHANNEL_ID='1531857208781045831';
const AIRLINE_MAX_FLIGHT_SLOTS=5;
const AIRLINE_SLOT_COSTS={2:1000000,3:2500000,4:5000000,5:10000000};
const ENTERPRISE_MAX_LEVEL=10;
const ENTERPRISE_REVENUE_BONUS_PER_LEVEL=0.04;
const ENTERPRISE_UPGRADE_COSTS={2:1000000,3:2500000,4:5000000,5:10000000,6:20000000,7:40000000,8:75000000,9:125000000,10:200000000};
const TRANSPORT_LICENSE_TERM_MS=7*24*60*60*1000;
const TRANSPORT_DAILY_FULL_REVENUE_RUNS=3;
const TRANSPORT_DAILY_REVENUE_STEP=0.05;
const TRANSPORT_DAILY_MIN_REVENUE_MULTIPLIER=0.50;
const HIGH_STAKE_RAKE_TIERS=[
  {minimum:100_000_000,rate:0.03},
  {minimum:10_000_000,rate:0.02},
  {minimum:1_000_000,rate:0.01}
];
const ASSET_AUCTION_DURATION_MS=12*60*60*1000;
const ASSET_AUCTION_EXTENSION_MS=5*60*1000;
const ASSET_AUCTION_MIN_INCREMENT=100000;
const ASSET_AUCTION_MIN_INCREMENT_RATE=0.05;
const ASSET_AUCTION_MIN_START_PRICE=5000000;
const assetAuctionPool=[...auctionLimitedVehicleIds];
const CASINO_VAULT_LOOT_RATE=0.50;
const CASINO_VAULT_MAX_SUCCESS_RATE=25;
const CASINO_SECURITY_BASE_HP=24;
const CASINO_SECURITY_HP_PER_MEMBER=5;
const CASINO_SECURITY_ESCAPE_PENALTY=10;
const TRANSPORT_REGISTRATION_FEE=300000;
const TRANSPORT_COMPLETION_CHANNEL_ID=AIRLINE_COMPLETION_CHANNEL_ID;
const airportAssetIds=[
  'macau_bay_international_airport','pearl_delta_international_airport','imperial_global_aviation_city',
  'fuji_sakura_international_airport','liberty_star_international_airport','coral_coast_international_airport',
  'emerald_tropics_international_airport','skyreach_summit_international_airport',
  'sunrise_harbor_international_airport','aurora_fjord_international_airport','golden_dunes_international_airport',
  'neon_lotus_metropolitan_airport','alpine_crystal_international_airport','amazon_canopy_international_airport',
  'aegean_sapphire_international_airport','obsidian_aurora_intercontinental_airport'
];
const passengerAirlinerIds=new Set([
  'boeing_747_400','airbus_a380_800','boeing_777_300er','airbus_a350_1000','boeing_787_9_dreamliner',
  'airbus_a321neo','boeing_737_max_8','airbus_a320neo','embraer_e190_e2','bombardier_crj900',
  'boeing_787_9_midnight','airbus_a350_1000_midnight','embraer_e195_e2_midnight',
  'boeing_787_9_snow','airbus_a350_1000_snow','embraer_e195_e2_snow','puppy_luxury_airliner',
  'boeing_777_300er_lucky_wings','boeing_777_300er_myna_starlight',
  'livery_neon_lotus_a350','livery_koi_ocean_787','livery_crimson_racing_777','livery_jade_dragon_a330','livery_aurora_polar_787',
  'livery_sakura_express_777','livery_tropical_parrot_a350','livery_obsidian_casino_747','livery_galaxy_whale_a380','livery_rainbow_leopard_737'
]);
const airlineRoutes={
  regional:{name:'🏝️ 港澳台區域快線',description:'高頻短程航班，適合剛成立的航空公司。',durationMs:10*60*1000,baseRevenue:63750,operatingCost:25000,stamina:10,minTier:1},
  east_asia:{name:'🌏 東亞商務航線',description:'連結亞洲主要商務城市的中程航線。',durationMs:30*60*1000,baseRevenue:172500,operatingCost:75000,stamina:20,minTier:1},
  intercontinental:{name:'🌐 跨洲國際航線',description:'需要大型國際機場支援的長程高收益航線。',durationMs:60*60*1000,baseRevenue:450000,operatingCost:210000,stamina:35,minTier:2},
  first_class_world:{name:'👑 環球頭等艙航線',description:'只由帝國環球航空城開放的頂級環球航線。',durationMs:120*60*1000,baseRevenue:1125000,operatingCost:600000,stamina:50,minTier:3},
  neon_bay_shuttle:{name:'🌃 灣區霓虹快線',description:'穿梭海灣商圈與鄰近都會的高頻入門短途航線。',durationMs:15*60*1000,baseRevenue:90000,operatingCost:38000,stamina:12,minTier:1},
  alpine_lake_express:{name:'🏔️ 阿爾卑斯湖岸快線',description:'沿雪峰與冰河湖飛行的觀光商務短途航線。',durationMs:25*60*1000,baseRevenue:142500,operatingCost:60000,stamina:16,minTier:1},
  aegean_resort_hop:{name:'🏖️ 愛琴海度假短航',description:'串聯地中海度假島嶼與海岸城市的精品短途航線。',durationMs:45*60*1000,baseRevenue:270000,operatingCost:120000,stamina:24,minTier:2},
  polar_night_longhaul:{name:'🌌 極夜洲際長程航線',description:'跨越極圈與大洋的三小時長程航班，需要大型國際機場支援。',durationMs:3*60*60*1000,baseRevenue:1575000,operatingCost:780000,stamina:55,minTier:2},
  pacific_crown_longhaul:{name:'🌊 太平洋皇冠長途航線',description:'跨越大洋、串聯海灣金融城與西岸樞紐的旗艦長途航班。',durationMs:3*60*60*1000,baseRevenue:1850000,operatingCost:920000,stamina:60,minTier:2},
  grand_world_odyssey:{name:'🌍 環球天際遠征航線',description:'歷時四小時、橫跨多個大洲的最高階遠征航線。',durationMs:4*60*60*1000,baseRevenue:2550000,operatingCost:1350000,stamina:70,minTier:3},
  jade_archipelago_corridor:{name:'💚 翡翠群島商務線',description:'串聯霓虹灣都、翡翠群島與海上航空城的精品商務航線。',durationMs:35*60*1000,baseRevenue:230000,operatingCost:95000,stamina:20,minTier:1,image:'transport/maps/airline/jade_archipelago_corridor.png'},
  crimson_desert_transcontinental:{name:'🏜️ 赤金沙漠跨洲線',description:'橫越紅岩峽谷、沙漠綠洲與海岸樞紐的高價跨洲航線。',durationMs:90*60*1000,baseRevenue:760000,operatingCost:340000,stamina:40,minTier:2,image:'transport/maps/airline/crimson_desert_transcontinental.png'},
  orbital_aurora_gateway:{name:'🌌 星環極光天際線',description:'飛越極地山脈與極光海域、連接三座天際空港的最高階航線。',durationMs:5*60*60*1000,baseRevenue:3400000,operatingCost:1850000,stamina:78,minTier:3,image:'transport/maps/airline/orbital_aurora_gateway.png'}
};
const transportStationIds=[
  'grand_bay_high_speed_rail_terminal',
  'lotus_metropolitan_coach_terminal',
  'harbor_crown_freight_terminal',
  'coral_bay_marina',
  'ocean_crown_maritime_port',
  'blacktide_deepwater_terminal'
];
const transportStationIdByType={
  rail:'grand_bay_high_speed_rail_terminal',
  coach:'lotus_metropolitan_coach_terminal',
  freight:'harbor_crown_freight_terminal',
  shipping:'ocean_crown_maritime_port'
};
const transportBusinessTypes={
  rail:{name:'鐵路運輸',emoji:'🚄',stationLabel:'火車站',operationLabel:'列車班次',color:0xE53935},
  coach:{name:'城際客運',emoji:'🚌',stationLabel:'客運站',operationLabel:'客運班次',color:0x1565C0},
  freight:{name:'物流貨運',emoji:'🚛',stationLabel:'貨運站',operationLabel:'物流任務',color:0xF57C00},
  shipping:{name:'海上船運',emoji:'⚓',stationLabel:'海運港口',operationLabel:'船運航程',color:0x0077B6}
};
const transportRoutes={
  rail_metro_commuter:{name:'🚆 都會通勤快線',type:'rail',description:'高密度城市通勤列車，週轉快速且收益穩定。',durationMs:10*60*1000,baseRevenue:72000,operatingCost:22000,stamina:8},
  rail_intercity_business:{name:'🚄 城際商務特快',type:'rail',description:'串聯主要商業城市的高鐵班次。',durationMs:30*60*1000,baseRevenue:245000,operatingCost:80000,stamina:18},
  rail_night_express:{name:'🌙 跨區夜行特快',type:'rail',description:'長距離夜間列車，提供臥鋪與高價商務運輸。',durationMs:60*60*1000,baseRevenue:620000,operatingCost:220000,stamina:32},
  rail_harbor_coastal_liner:{name:'🚆 海灣沿岸城際線',type:'rail',description:'連接港口與沿岸城市的中程鐵路，兼顧通勤與商務客流。',durationMs:20*60*1000,baseRevenue:155000,operatingCost:52000,stamina:12},
  rail_alpine_scenic_express:{name:'🏔️ 雪嶺景觀特快',type:'rail',description:'穿越山谷與湖區的觀光特快，景觀座席帶來更高票價。',durationMs:45*60*1000,baseRevenue:410000,operatingCost:145000,stamina:24},
  rail_aurora_interregional:{name:'🌌 極光跨區長途線',type:'rail',description:'橫跨北境與多座樞紐城市的長途旗艦班次。',durationMs:90*60*1000,baseRevenue:900000,operatingCost:330000,stamina:38},
  rail_continental_sleeper:{name:'🛏️ 大陸橫貫臥鋪列車',type:'rail',description:'連結多座都會與夜間樞紐的超長程臥鋪班次。',durationMs:3*60*60*1000,baseRevenue:1750000,operatingCost:680000,stamina:52},
  rail_sakura_river_express:{name:'🌸 櫻河谷景觀特快',type:'rail',description:'沿櫻花河谷、梯田與湖畔小鎮運行的精品景觀列車。',durationMs:25*60*1000,baseRevenue:210000,operatingCost:70000,stamina:14,image:'transport/maps/rail/sakura_river_express.png'},
  rail_crimson_canyon_highland:{name:'🏜️ 赤岩峽谷高原線',type:'rail',description:'穿越赤岩峽谷、高原礦城與拱橋樞紐的長程山岳鐵路。',durationMs:70*60*1000,baseRevenue:720000,operatingCost:260000,stamina:34,image:'transport/maps/rail/crimson_canyon_highland.png'},
  rail_obsidian_continental_maglev:{name:'🖤 黑曜大陸磁浮線',type:'rail',description:'以高速磁浮串聯黑曜都會、雪山隧道與跨海金融城。',durationMs:210*60*1000,baseRevenue:2250000,operatingCost:900000,stamina:58,image:'transport/maps/rail/obsidian_continental_maglev.png'},
  coach_city_shuttle:{name:'🏙️ 都會接駁客運',type:'coach',description:'往返市中心與觀光區的高頻短程班次。',durationMs:8*60*1000,baseRevenue:45000,operatingCost:14000,stamina:6},
  coach_intercity_line:{name:'🛣️ 城際豪華客運',type:'coach',description:'以豪華巴士連結鄰近城市與轉運中心。',durationMs:20*60*1000,baseRevenue:125000,operatingCost:40000,stamina:12},
  coach_resort_tour:{name:'🎡 海灣觀光專線',type:'coach',description:'承接大型旅行團與度假區包車需求。',durationMs:45*60*1000,baseRevenue:360000,operatingCost:120000,stamina:24},
  coach_airport_connector:{name:'✈️ 機場接駁專線',type:'coach',description:'往返機場、火車站與市中心的高頻接駁客運。',durationMs:12*60*1000,baseRevenue:70000,operatingCost:22000,stamina:8},
  coach_mountain_scenic_loop:{name:'🏔️ 山城觀光環線',type:'coach',description:'串聯山城景點與溫泉度假區的季節觀光環線。',durationMs:35*60*1000,baseRevenue:220000,operatingCost:70000,stamina:18},
  coach_night_vip_sleeper:{name:'🌙 夜航尊榮客運',type:'coach',description:'提供臥躺座椅與夜間接駁服務的高級長途客運。',durationMs:75*60*1000,baseRevenue:560000,operatingCost:190000,stamina:30},
  coach_grand_tour_longhaul:{name:'🌍 環線遠征長途客運',type:'coach',description:'跨越海岸、山城與國境商圈的旗艦長途巴士班次，需要高階客運車隊。',durationMs:150*60*1000,baseRevenue:1280000,operatingCost:460000,stamina:44},
  coach_golden_coast_night_market:{name:'🏮 黃金海岸夜市環線',type:'coach',description:'串聯海岸夜市、霓虹商圈與城市轉運站的高頻觀光環線。',durationMs:18*60*1000,baseRevenue:105000,operatingCost:33000,stamina:9,image:'transport/maps/coach/golden_coast_night_market.png'},
  coach_emerald_hot_spring:{name:'♨️ 翡翠森林溫泉線',type:'coach',description:'穿越翡翠森林與山間湖泊、直達高級溫泉度假區。',durationMs:55*60*1000,baseRevenue:380000,operatingCost:130000,stamina:24,image:'transport/maps/coach/emerald_hot_spring.png'},
  coach_desert_star_crossborder:{name:'🌠 沙漠星河跨境線',type:'coach',description:'跨越沙漠星空公路、邊境關口與綠洲都會的旗艦客運。',durationMs:130*60*1000,baseRevenue:1050000,operatingCost:390000,stamina:40,image:'transport/maps/coach/desert_star_crossborder.png'},
  freight_city_distribution:{name:'📦 城市配送專案',type:'freight',description:'處理商圈、倉庫與門市間的快速配送。',durationMs:15*60*1000,baseRevenue:120000,operatingCost:38000,stamina:10},
  freight_port_logistics:{name:'🏗️ 港區貨櫃聯運',type:'freight',description:'整合貨櫃場、鐵路與卡車的港區物流任務。',durationMs:50*60*1000,baseRevenue:440000,operatingCost:150000,stamina:24},
  freight_continental_contract:{name:'🌐 跨境物流合約',type:'freight',description:'承攬高價值跨境貨物與長途供應鏈合約。',durationMs:2*60*60*1000,baseRevenue:1300000,operatingCost:500000,stamina:42},
  freight_cold_chain_network:{name:'❄️ 冷鏈生鮮配送網',type:'freight',description:'維持低溫品質、串聯農場與城市倉儲的冷鏈物流。',durationMs:25*60*1000,baseRevenue:210000,operatingCost:68000,stamina:14},
  freight_rail_intermodal:{name:'🚆 鐵公聯運幹線',type:'freight',description:'以鐵路長途幹線搭配卡車接駁的高容量貨運任務。',durationMs:75*60*1000,baseRevenue:780000,operatingCost:280000,stamina:32},
  freight_ocean_bridge_contract:{name:'🌊 海陸跨境合約',type:'freight',description:'承接港口、鐵路與公路聯運的高價值跨境供應鏈。',durationMs:3*60*60*1000,baseRevenue:1900000,operatingCost:760000,stamina:50},
  freight_transcontinental_corridor:{name:'🛰️ 跨洲長途運輸走廊',type:'freight',description:'串聯港口、自由貿易區與內陸貨運中心的最高階超長程合約。',durationMs:4*60*60*1000,baseRevenue:2750000,operatingCost:1120000,stamina:62},
  freight_neon_ecommerce_grid:{name:'🌃 霓虹電商物流網',type:'freight',description:'串接都會倉儲、電商園區與智慧配送中心的即時物流網。',durationMs:20*60*1000,baseRevenue:175000,operatingCost:56000,stamina:12,image:'transport/maps/freight/neon_ecommerce_grid.png'},
  freight_volcanic_mining_haul:{name:'🌋 火山礦區重載線',type:'freight',description:'往返火山礦場、黑曜煉製廠與深水散裝碼頭的重載合約。',durationMs:95*60*1000,baseRevenue:1050000,operatingCost:400000,stamina:38,image:'transport/maps/freight/volcanic_mining_haul.png'},
  freight_polar_research_supply:{name:'🧊 極地科研補給廊道',type:'freight',description:'穿越冰棚與極光雪原，為科研基地和天文台運送高價物資。',durationMs:210*60*1000,baseRevenue:2350000,operatingCost:940000,stamina:58,image:'transport/maps/freight/polar_research_supply.png'},
  shipping_harbor_island_cruise:{name:'🛥️ 港灣海島巡航',type:'shipping',description:'往返港灣與度假島嶼的精品短程巡航，客流穩定。',durationMs:18*60*1000,baseRevenue:135000,operatingCost:44000,stamina:12},
  shipping_strait_ferry:{name:'⛴️ 海峽商務渡輪',type:'shipping',description:'串聯兩岸商業港口與免稅區的高頻渡輪航線。',durationMs:45*60*1000,baseRevenue:430000,operatingCost:155000,stamina:26},
  shipping_ocean_luxury_voyage:{name:'🛳️ 蔚藍奢華遠洋航程',type:'shipping',description:'提供頂級客艙、海上娛樂與島國停靠服務的長程郵輪航程。',durationMs:100*60*1000,baseRevenue:980000,operatingCost:380000,stamina:42},
  shipping_deep_sea_expedition:{name:'🌌 深海星航遠征',type:'shipping',description:'深入外海與極光水域的旗艦航程，適合高階船運公司。',durationMs:3*60*60*1000,baseRevenue:2180000,operatingCost:920000,stamina:58},
  shipping_jade_delta_trade:{name:'🐉 翡翠三角洲商貿線',type:'shipping',description:'穿梭翡翠河口、濕地商港與海岸自由港的精品商貿航線。',durationMs:30*60*1000,baseRevenue:260000,operatingCost:90000,stamina:18,image:'transport/maps/shipping/jade_delta_trade.png'},
  shipping_crimson_volcano_archipelago:{name:'🌋 緋紅火山群島航路',type:'shipping',description:'迂迴火山群島、黑沙碼頭與奢華海港的高價遠洋航路。',durationMs:85*60*1000,baseRevenue:820000,operatingCost:310000,stamina:36,image:'transport/maps/shipping/crimson_volcano_archipelago.png'},
  shipping_polar_aurora_ice_sea:{name:'🧊 極光冰海遠征線',type:'shipping',description:'由破冰船穿越極光冰海、研究港與極地深水城的最高階遠征。',durationMs:240*60*1000,baseRevenue:2850000,operatingCost:1200000,stamina:66,image:'transport/maps/shipping/polar_aurora_ice_sea.png'}
};
const TRAIN_BLIND_BOX_SINGLE_PRICE=50000;
const TRAIN_STARTER_ASSET_ID='train_starter_service_commuter';
const TRAIN_GARAGE_BASE_CAPACITY=1;
const TRAIN_GARAGE_MAX_CAPACITY=20;
const trainBlindBoxRates={
  train_city_glow_commuter:15,
  train_bay_breeze_commuter:14,
  train_greenfield_diesel:13,
  train_harbor_regional_express:12,
  train_crimson_mist_mountain:10,
  train_blue_tide_double_decker:9,
  train_golden_bay_business:8,
  train_sakura_snow_sightseeing:6,
  train_obsidian_night_sleeper:5,
  train_skyreach_maglev:4,
  train_imperial_crown_high_speed:2.5,
  train_orbital_aurora_superconducting:1.5
};
const trainBlindBoxIds=Object.keys(trainBlindBoxRates);
const trainShopAssetIds=[
  'train_silverwing_metropolitan_express','train_coral_coast_panorama','train_emerald_titan_freight',
  'train_royal_blue_diamond_sleeper','train_crimson_phoenix_high_speed'
];
const trainAssetIds=[TRAIN_STARTER_ASSET_ID,...trainBlindBoxIds,...trainShopAssetIds];
const freightTruckIds=[
  'truck_copper_canyon_hauler','truck_azure_tide_refrigerated','truck_emerald_city_delivery','truck_royal_crown_logistics',
  'truck_crimson_mountain_climber','truck_sapphire_coastal_freighter','truck_golden_sun_bulkmaster','truck_midnight_stealth_carrier',
  'truck_jade_river_tanker','truck_silver_frost_express','truck_neon_lotus_cityrunner','truck_ironwood_heavy_lifter',
  'truck_coral_reef_logistics','truck_violet_comet_courier','truck_emberforge_armored','truck_aurora_polar_freighter',
  'truck_harbor_blue_containerliner','truck_sunset_peach_foodliner','truck_obsidian_titan_transporter','truck_starlight_silver_longhaul','truck_bage_blackgold_rival',
  ...auctionLimitedTruckIds
];
const TRANSPORT_COACH_DEFAULT_VEHICLE_ID='coach_basic_fleet';
const TRANSPORT_FREIGHT_DEFAULT_VEHICLE_ID='freight_basic_fleet';
const TRANSPORT_SHIPPING_DEFAULT_VEHICLE_ID='shipping_basic_fleet';
const shippingVesselIds=['yacht','cruise','going_merry','luxury_submarine','ghost_pirate_ship',...shippingShopAssetIds,...shippingBlindBoxIds];
const SHIPPING_BERTH_EXPANSION_ID='shipping_berth_expansion';
function ownedShippingDockRows(g,u) {
  return assetsOf(g,u).filter(row=>assetCatalog[row.asset_id]?.transportType==='shipping'&&row.quantity>0);
}
function shippingBerthCapacity(g,u) {
  const dockBerths=ownedShippingDockRows(g,u).reduce((total,row)=>total+(assetCatalog[row.asset_id]?.shippingBerths||0)*row.quantity,0);
  return dockBerths+assetQuantity(g,u,SHIPPING_BERTH_EXPANSION_ID);
}
function ownedShippingVesselCount(g,u) {
  return assetsOf(g,u).filter(row=>shippingVesselIds.includes(row.asset_id)).reduce((total,row)=>total+row.quantity,0);
}
function shippingBerthStatus(g,u) {
  const docks=ownedShippingDockRows(g,u),capacity=shippingBerthCapacity(g,u),vessels=ownedShippingVesselCount(g,u);
  return {docks,capacity,vessels,available:Math.max(0,capacity-vessels),overCapacity:Math.max(0,vessels-capacity)};
}
const trainRarityRank={一般:1,稀有:2,史詩:3,傳說:4};
function drawWeightedAssetId(assetIds,rates,random=Math.random) {
  const roll=random()*100;
  let cumulative=0;
  for(const assetId of assetIds) {
    cumulative+=rates[assetId];
    if(roll<cumulative) return assetId;
  }
  return assetIds.at(-1);
}
const dailyBlindBoxTables={train:'train_blind_box_daily',coach:'coach_blind_box_daily',shipping:'shipping_blind_box_daily'};
function dailyBlindBoxPurchasedToday(type,g,u) {
  const table=dailyBlindBoxTables[type];
  if(!table) throw new Error('不支援的每日盲盒類型');
  return db.prepare(`SELECT purchase_day FROM ${table} WHERE guild_id=? AND user_id=?`).get(g,u)?.purchase_day===trainBlindBoxDay();
}
function openDailyBlindBox(g,u,{type,price,assetIds,rates,ledgerKind,reason,alreadyPurchasedMessage,beforeOpen}) {
  const table=dailyBlindBoxTables[type];
  if(!table) throw new Error('不支援的每日盲盒類型');
  ensureWallet(g,u);
  db.exec('BEGIN IMMEDIATE');
  try {
    const day=trainBlindBoxDay();
    if(db.prepare(`SELECT purchase_day FROM ${table} WHERE guild_id=? AND user_id=?`).get(g,u)?.purchase_day===day) throw new Error(alreadyPurchasedMessage);
    beforeOpen?.();
    if(balance(g,u)<price) throw new Error(`金幣不足，需要 ${fmt(price)}`);
    const next=changeBalanceUnlocked(g,u,-price,ledgerKind,u,reason);
    const assetId=drawWeightedAssetId(assetIds,rates);
    addAssetQuantity(g,u,assetId,1);
    ensureAssetBuff(g,u,assetId,'transport');
    db.prepare(`INSERT INTO ${table}(guild_id,user_id,purchase_day) VALUES(?,?,?)
      ON CONFLICT(guild_id,user_id) DO UPDATE SET purchase_day=excluded.purchase_day,updated_at=CURRENT_TIMESTAMP`).run(g,u,day);
    db.exec('COMMIT');
    return {assetId,next};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function openShippingBlindBox(g,u) {
  return openDailyBlindBox(g,u,{
    type:'shipping',price:SHIPPING_BLIND_BOX_SINGLE_PRICE,assetIds:shippingBlindBoxIds,rates:shippingBlindBoxRates,
    ledgerKind:'shipping_blind_box',reason:'購買每日船運盲盒 x1',alreadyPurchasedMessage:'你今天已購買過船運盲盒，請於台北時間明天再來',
    beforeOpen:()=>{
      const berth=shippingBerthStatus(g,u);
      if(!berth.docks.length) throw new Error('請先到 /資產商城 購買碼頭，才能開啟船運盲盒');
      if(berth.available<1) throw new Error(`船位不足（目前船舶 ${berth.vessels}/${berth.capacity}），請先購買船位擴建權`);
    }
  });
}
function shippingBlindBoxCatalogRow(ownerId,selected=null) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`shipping_blind_box_catalog:${ownerId}`)
    .setPlaceholder('查看 10 艘船舶、圖片與機率')
    .addOptions(shippingBlindBoxIds.map(assetId=>{
      const asset=assetCatalog[assetId];
      return {label:asset.name.replace(/^[^A-Za-z0-9\u3400-\u9FFF]+/u,'').slice(0,100),description:`${asset.rarity}｜${shippingBlindBoxRates[assetId]}%｜船運營收 +${Math.round(asset.shipRevenueBonus*100)}%`.slice(0,100),value:assetId,default:assetId===selected};
    })));
}
function shippingBlindBoxComponents(g,ownerId,selected=null) {
  const berth=shippingBerthStatus(g,ownerId),purchased=dailyBlindBoxPurchasedToday('shipping',g,ownerId),blocked=!berth.docks.length||berth.available<1;
  return [
    new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`shipping_blind_box_open:${ownerId}`).setLabel(purchased?'今日已購買':blocked?'需要空船位':`每日一盒｜${fmt(SHIPPING_BLIND_BOX_SINGLE_PRICE)}`).setEmoji('🎫').setStyle(ButtonStyle.Primary).setDisabled(purchased||blocked)),
    shippingBlindBoxCatalogRow(ownerId,selected),
    new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`transport_hub_home:${ownerId}`).setLabel('交通事業首頁').setEmoji('🧭').setStyle(ButtonStyle.Secondary))
  ];
}
function shippingBlindBoxOverviewPayload(g,u,notice='') {
  const berth=shippingBerthStatus(g,u),owned=assetsOf(g,u).filter(row=>shippingBlindBoxIds.includes(row.asset_id)&&row.quantity>0),ownedKinds=owned.length;
  const best=assetsOf(g,u).filter(row=>shippingVesselIds.includes(row.asset_id)&&row.quantity>0).sort((a,b)=>(assetCatalog[b.asset_id]?.shipRevenueBonus||0)-(assetCatalog[a.asset_id]?.shipRevenueBonus||0))[0];
  const showcase=assetCatalog.ship_box_starlight_leviathan,purchased=dailyBlindBoxPurchasedToday('shipping',g,u),bestText=best?`${assetCatalog[best.asset_id].name}｜船運營收 **+${Math.round(assetCatalog[best.asset_id].shipRevenueBonus*100)}%**`:'尚未持有船舶';
  const embed=new EmbedBuilder().setColor(0x0B4F6C).setTitle('⚓ 船運盲盒｜10 艘限定船舶')
    .setDescription(`${notice?`${notice}\n\n`:''}每盒：**${fmt(SHIPPING_BLIND_BOX_SINGLE_PRICE)}**｜每日限購：**1 盒**\n今日狀態：**${purchased?'已購買':'尚未購買'}**（台北時間每日重置）\n\n每次開箱都需要 **1 個空船位**；碼頭：**${berth.docks.length} 座**｜停泊：**${berth.vessels}/${berth.capacity} 艘**｜空位：**${berth.available}**。\n抽到的船舶可在 **海上船運 → 選擇事業載具** 中配置，同類型船舶不重複疊加。\n\n**獎池收藏**\n已收集：**${ownedKinds}/10 種**\n最佳船舶：${bestText}\n金庫：**${fmt(balance(g,u))}**`)
    .setFooter({text:'使用下拉選單可查看每艘船的圖片、機率與船運營收加成'});
  return {...assetMediaPayload(embed,'ship_box_starlight_leviathan',showcase),components:shippingBlindBoxComponents(g,u)};
}
function shippingBlindBoxCatalogPayload(g,u,assetId) {
  const asset=assetCatalog[assetId];
  if(!asset||!shippingBlindBoxIds.includes(assetId)) throw new Error('找不到這艘船舶');
  const embed=new EmbedBuilder().setColor(trainRarityColor(asset.rarity)).setTitle(asset.name)
    .setDescription(`稀有度：**${asset.rarity}**\n抽取機率：**${shippingBlindBoxRates[assetId]}%／每盒**\n船運班次營收：**+${Math.round(asset.shipRevenueBonus*100)}%**\n參考價值：**${fmt(asset.price)}**\n目前持有：**${assetQuantity(g,u,assetId)} 艘**\n\n${asset.description}`);
  return {...assetMediaPayload(embed,assetId,asset),components:shippingBlindBoxComponents(g,u,assetId)};
}
function shippingBlindBoxResultPayload(g,u,result) {
  const asset=assetCatalog[result.assetId];
  const embed=new EmbedBuilder().setColor(trainRarityColor(asset.rarity)).setTitle(asset.rarity==='傳說'?'🌟 傳說船舶入港！':'⚓ 船運盲盒開箱成功！')
    .setDescription(`獲得：${asset.name}\n稀有度：**${asset.rarity}**\n船運營收：**+${Math.round(asset.shipRevenueBonus*100)}%**\n\n可立即在 **海上船運 → 選擇事業載具** 中配置。\n目前金庫：**${fmt(result.next)}**`);
  return {...assetMediaPayload(embed,result.assetId,asset),components:shippingBlindBoxComponents(g,u,result.assetId)};
}
function openCoachBlindBox(g,u) {
  return openDailyBlindBox(g,u,{
    type:'coach',price:COACH_BLIND_BOX_SINGLE_PRICE,assetIds:coachBlindBoxIds,rates:coachBlindBoxRates,
    ledgerKind:'train_blind_box',reason:'購買每日客運盲盒 x1',alreadyPurchasedMessage:'你今天已購買過客運盲盒，請於台北時間明天再來'
  });
}
function coachBlindBoxCatalogRow(ownerId,selected=null) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`coach_blind_box_catalog:${ownerId}`)
    .setPlaceholder('查看 10 輛巴士、圖片與機率')
    .addOptions(coachBlindBoxIds.map(assetId=>{
      const asset=assetCatalog[assetId];
      return {label:asset.name.replace(/^[^A-Za-z0-9\u3400-\u9FFF]+/u,'').slice(0,100),description:`${asset.rarity}｜${coachBlindBoxRates[assetId]}%｜客運營收 +${Math.round(asset.coachRevenueBonus*100)}%`.slice(0,100),value:assetId,default:assetId===selected};
    })));
}
function coachBlindBoxComponents(g,ownerId,selected=null) {
  const purchased=dailyBlindBoxPurchasedToday('coach',g,ownerId);
  return [
    new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`coach_blind_box_open:${ownerId}`).setLabel(purchased?'今日已購買':`每日一盒｜${fmt(COACH_BLIND_BOX_SINGLE_PRICE)}`).setEmoji('🎫').setStyle(ButtonStyle.Primary).setDisabled(purchased)),
    coachBlindBoxCatalogRow(ownerId,selected),
    new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`transport_hub_home:${ownerId}`).setLabel('交通事業首頁').setEmoji('🧭').setStyle(ButtonStyle.Secondary))
  ];
}
function coachBlindBoxOverviewPayload(g,u,notice='') {
  const owned=assetsOf(g,u).filter(row=>coachBlindBoxIds.includes(row.asset_id)&&row.quantity>0),ownedKinds=owned.length;
  const best=assetsOf(g,u).filter(row=>coachAssetIds.includes(row.asset_id)&&row.quantity>0).sort((a,b)=>(assetCatalog[b.asset_id]?.coachRevenueBonus||0)-(assetCatalog[a.asset_id]?.coachRevenueBonus||0))[0];
  const showcase=assetCatalog.coach_box_starlight_sleeper,purchased=dailyBlindBoxPurchasedToday('coach',g,u);
  const bestText=best?`${assetCatalog[best.asset_id].name}｜客運營收 **+${Math.round(assetCatalog[best.asset_id].coachRevenueBonus*100)}%**`:'尚未持有客運巴士';
  const embed=new EmbedBuilder().setColor(0x1565C0).setTitle('🚌 客運盲盒｜10 輛長途巴士')
    .setDescription(`${notice?`${notice}\n\n`:''}每盒：**${fmt(COACH_BLIND_BOX_SINGLE_PRICE)}**｜每日限購：**1 盒**\n今日狀態：**${purchased?'已購買':'尚未購買'}**（台北時間每日重置）\n\n抽到的客運巴士可在 **城際客運 → 選擇事業載具** 中投入營運；同類型巴士不重複疊加，系統使用你選擇的一輛。\n\n**獎池收藏**\n已收集：**${ownedKinds}/10 種**\n最佳巴士：${bestText}\n金庫：**${fmt(balance(g,u))}**`)
    .setFooter({text:'使用下拉選單可查看每輛巴士的圖片、機率與客運營收加成'});
  return {...assetMediaPayload(embed,'coach_box_starlight_sleeper',showcase),components:coachBlindBoxComponents(g,u)};
}
function coachBlindBoxCatalogPayload(g,u,assetId) {
  const asset=assetCatalog[assetId];
  if(!asset||!coachBlindBoxIds.includes(assetId)) throw new Error('找不到這輛客運巴士');
  const embed=new EmbedBuilder().setColor(trainRarityColor(asset.rarity)).setTitle(asset.name)
    .setDescription(`稀有度：**${asset.rarity}**\n抽取機率：**${coachBlindBoxRates[assetId]}%／每盒**\n客運班次營收：**+${Math.round(asset.coachRevenueBonus*100)}%**\n參考價值：**${fmt(asset.price)}**\n目前持有：**${assetQuantity(g,u,assetId)} 輛**\n\n${asset.description}`);
  return {...assetMediaPayload(embed,assetId,asset),components:coachBlindBoxComponents(g,u,assetId)};
}
function coachBlindBoxResultPayload(g,u,result) {
  const asset=assetCatalog[result.assetId];
  const embed=new EmbedBuilder().setColor(trainRarityColor(asset.rarity)).setTitle('🎉 客運盲盒開箱成功！')
    .setDescription(`獲得：${asset.name}\n稀有度：**${asset.rarity}**\n客運營收：**+${Math.round(asset.coachRevenueBonus*100)}%**\n\n可立即在 **城際客運 → 選擇事業載具** 中配置。\n目前金庫：**${fmt(result.next)}**`);
  return {...assetMediaPayload(embed,result.assetId,asset),components:coachBlindBoxComponents(g,u,result.assetId)};
}
function ownsRailStation(g,u) {
  return assetQuantity(g,u,'grand_bay_high_speed_rail_terminal')>0;
}
function ensureStarterTrain(g,u) {
  if(!ownsRailStation(g,u)) return false;
  if(assetQuantity(g,u,TRAIN_STARTER_ASSET_ID)>0) return false;
  ensureWallet(g,u);
  let granted=false;
  db.exec('BEGIN IMMEDIATE');
  try {
    if(assetQuantity(g,u,TRAIN_STARTER_ASSET_ID)<1) {
      addAssetQuantity(g,u,TRAIN_STARTER_ASSET_ID,1);
      ensureAssetBuff(g,u,TRAIN_STARTER_ASSET_ID,'transport');
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
        .run(g,u,0,balance(g,u),'asset_prize',u,`火車站業主系統配給：${assetCatalog[TRAIN_STARTER_ASSET_ID].name}`);
      granted=true;
    }
    db.exec('COMMIT');
    return granted;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function ownedBlindBoxTrainRows(g,u) {
  return assetsOf(g,u).filter(row=>trainBlindBoxIds.includes(row.asset_id));
}
function ownedGarageTrainRows(g,u) {
  return assetsOf(g,u).filter(row=>trainAssetIds.includes(row.asset_id)&&row.asset_id!==TRAIN_STARTER_ASSET_ID);
}
function ownedGarageTrainCount(g,u) {
  return ownedGarageTrainRows(g,u).reduce((total,row)=>total+Math.max(0,Number(row.quantity)||0),0);
}
function ensureTrainGarage(g,u) {
  const existing=db.prepare('SELECT * FROM train_garages WHERE guild_id=? AND user_id=?').get(g,u);
  const grandfatheredCapacity=Math.min(TRAIN_GARAGE_MAX_CAPACITY,Math.max(TRAIN_GARAGE_BASE_CAPACITY,ownedGarageTrainCount(g,u)));
  if(!existing) {
    db.prepare('INSERT INTO train_garages(guild_id,user_id,capacity) VALUES(?,?,?)').run(g,u,grandfatheredCapacity);
  } else if(existing.capacity<grandfatheredCapacity) {
    db.prepare('UPDATE train_garages SET capacity=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(grandfatheredCapacity,g,u);
  }
  return db.prepare('SELECT * FROM train_garages WHERE guild_id=? AND user_id=?').get(g,u);
}
function trainGarageUpgradeCost(currentCapacity) {
  if(currentCapacity>=TRAIN_GARAGE_MAX_CAPACITY) return null;
  return 100000+Math.max(0,currentCapacity-1)*50000;
}
function buyTrainGarageSlot(g,u) {
  ensureWallet(g,u);
  ensureTrainGarage(g,u);
  db.exec('BEGIN IMMEDIATE');
  try {
    const garage=db.prepare('SELECT * FROM train_garages WHERE guild_id=? AND user_id=?').get(g,u);
    if(garage.capacity>=TRAIN_GARAGE_MAX_CAPACITY) throw new Error(`列車車庫已達上限 ${TRAIN_GARAGE_MAX_CAPACITY} 格`);
    const cost=trainGarageUpgradeCost(garage.capacity);
    if(balance(g,u)<cost) throw new Error(`金幣不足，需要 ${fmt(cost)}`);
    const next=changeBalanceUnlocked(g,u,-cost,'transport_operation',u,`擴充列車車庫至 ${garage.capacity+1} 格`);
    db.prepare('UPDATE train_garages SET capacity=capacity+1,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(g,u);
    db.exec('COMMIT');
    return {capacity:garage.capacity+1,cost,next};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function ownedTrainRows(g,u) {
  ensureStarterTrain(g,u);
  return assetsOf(g,u).filter(row=>trainAssetIds.includes(row.asset_id));
}
function bestOwnedTrain(g,u) {
  return ownedTrainRows(g,u).sort((a,b)=>(assetCatalog[b.asset_id]?.trainRevenueBonus||0)-(assetCatalog[a.asset_id]?.trainRevenueBonus||0))[0]||null;
}
function bestOwnedFreightTruck(g,u) {
  return assetsOf(g,u)
    .filter(row=>freightTruckIds.includes(row.asset_id)&&row.quantity>0)
    .sort((a,b)=>(assetCatalog[b.asset_id]?.truckRevenueBonus||0)-(assetCatalog[a.asset_id]?.truckRevenueBonus||0))[0]||null;
}
function transportBusinessVehicleOptions(g,u,businessType) {
  requireTransportBusinessType(businessType);
  if(businessType==='rail') {
    return ownedTrainRows(g,u).map(row=>({
      id:row.asset_id,
      asset:assetCatalog[row.asset_id],
      bonus:assetCatalog[row.asset_id]?.trainRevenueBonus||0
    }));
  }
  if(businessType==='freight') {
    const owned=assetsOf(g,u)
      .filter(row=>freightTruckIds.includes(row.asset_id)&&row.quantity>0)
      .map(row=>({id:row.asset_id,asset:assetCatalog[row.asset_id],bonus:assetCatalog[row.asset_id]?.truckRevenueBonus||0}));
    return [{id:TRANSPORT_FREIGHT_DEFAULT_VEHICLE_ID,asset:null,bonus:0,name:'🚛 基礎貨運車隊',description:'系統提供的基本貨運車隊，沒有額外加成。'},...owned];
  }
  if(businessType==='shipping') {
    const owned=assetsOf(g,u)
      .filter(row=>shippingVesselIds.includes(row.asset_id)&&row.quantity>0)
      .map(row=>({id:row.asset_id,asset:assetCatalog[row.asset_id],bonus:assetCatalog[row.asset_id]?.shipRevenueBonus||0}));
    return [{id:TRANSPORT_SHIPPING_DEFAULT_VEHICLE_ID,asset:null,bonus:0,name:'⚓ 基礎船運船隊',description:'系統提供的基本船運船隊，沒有額外加成。'},...owned];
  }
  const owned=assetsOf(g,u)
    .filter(row=>coachAssetIds.includes(row.asset_id)&&row.quantity>0)
    .map(row=>({id:row.asset_id,asset:assetCatalog[row.asset_id],bonus:assetCatalog[row.asset_id]?.coachRevenueBonus||0}));
  return [{id:TRANSPORT_COACH_DEFAULT_VEHICLE_ID,asset:null,bonus:0,name:'🚌 基礎客運車隊',description:'系統提供的基本客運車隊，沒有額外加成。'},...owned];
}
function selectedTransportBusinessVehicle(g,u,businessType,company) {
  const options=transportBusinessVehicleOptions(g,u,businessType);
  let selected=options.find(option=>option.id===company?.vehicle_id);
  if(!selected) {
    if(businessType==='rail') {
      const best=bestOwnedTrain(g,u);
      selected=options.find(option=>option.id===best?.asset_id);
    } else if(businessType==='freight') {
      const best=bestOwnedFreightTruck(g,u);
      selected=options.find(option=>option.id===best?.asset_id);
    } else if(businessType==='coach'||businessType==='shipping') {
      selected=options.filter(option=>option.asset).sort((a,b)=>(b.bonus||0)-(a.bonus||0))[0];
    }
    selected ||= options[0];
    if(company&&selected) {
      db.prepare('UPDATE transport_business_companies SET vehicle_id=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND business_type=?')
        .run(selected.id,company.guild_id,company.user_id,businessType);
      company.vehicle_id=selected.id;
    }
  }
  return selected||null;
}
function transportBusinessVehicleName(vehicle) {
  return vehicle?.asset?.name||vehicle?.name||'未配置事業載具';
}
function trainBlindBoxDay() {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function openTrainBlindBoxes(g,u,quantity=1) {
  if(quantity!==1) throw new Error('列車盲盒每天限購一盒，不提供十抽');
  ensureTrainGarage(g,u);
  const result=openDailyBlindBox(g,u,{
    type:'train',price:TRAIN_BLIND_BOX_SINGLE_PRICE,assetIds:trainBlindBoxIds,rates:trainBlindBoxRates,
    ledgerKind:'train_blind_box',reason:'購買每日列車盲盒 x1',alreadyPurchasedMessage:'你今天已購買過列車盲盒，請於台北時間明天再來',
    beforeOpen:()=>{
      const garage=db.prepare('SELECT capacity FROM train_garages WHERE guild_id=? AND user_id=?').get(g,u),used=ownedGarageTrainCount(g,u);
      if(used>=garage.capacity) throw new Error(`列車車庫已滿（${used}/${garage.capacity}），請先擴充車庫`);
    }
  });
  return {pulls:[result.assetId],total:TRAIN_BLIND_BOX_SINGLE_PRICE,next:result.next};
}
function trainRarityColor(rarity) {
  return {配給:0x546E7A,一般:0x78909C,稀有:0x42A5F5,史詩:0xAB47BC,傳說:0xFFD700}[rarity]||0x607D8B;
}
function trainBlindBoxCatalogRow(ownerId,selected=null) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`train_blind_box_catalog:${ownerId}`)
    .setPlaceholder('查看 12 輛列車、圖片與機率')
    .addOptions(trainBlindBoxIds.map(assetId=>{
      const asset=assetCatalog[assetId];
      return {
        label:asset.name.replace(/^[^A-Za-z0-9\u3400-\u9FFF]+/u,'').slice(0,100),
        description:`${asset.rarity}｜${trainBlindBoxRates[assetId]}%｜鐵路營收 +${Math.round(asset.trainRevenueBonus*100)}%`.slice(0,100),
        value:assetId,
        default:assetId===selected
      };
    })));
}
function trainBlindBoxComponents(g,ownerId,selected=null) {
  const garage=ensureTrainGarage(g,ownerId),used=ownedGarageTrainCount(g,ownerId);
  const purchased=dailyBlindBoxPurchasedToday('train',g,ownerId),full=used>=garage.capacity;
  const upgradeCost=trainGarageUpgradeCost(garage.capacity);
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`train_blind_box_open:${ownerId}:1`).setLabel(purchased?'今日已購買':full?'車庫已滿':`每日一盒｜${fmt(TRAIN_BLIND_BOX_SINGLE_PRICE)}`).setEmoji('🎫').setStyle(ButtonStyle.Primary).setDisabled(purchased||full),
      new ButtonBuilder().setCustomId(`train_garage_upgrade:${ownerId}`).setLabel(upgradeCost?`擴充至 ${garage.capacity+1} 格｜${fmt(upgradeCost)}`:`車庫已達 ${TRAIN_GARAGE_MAX_CAPACITY} 格`).setEmoji('🏗️').setStyle(ButtonStyle.Success).setDisabled(!upgradeCost)
    ),
    trainBlindBoxCatalogRow(ownerId,selected),
    new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`transport_hub_home:${ownerId}`).setLabel('交通事業首頁').setEmoji('🧭').setStyle(ButtonStyle.Secondary))
  ];
}
function trainBlindBoxOverviewPayload(g,u,notice='') {
  ensureStarterTrain(g,u);
  const owned=ownedBlindBoxTrainRows(g,u),ownedKinds=owned.filter(row=>row.quantity>0).length,best=bestOwnedTrain(g,u),showcase=assetCatalog.train_orbital_aurora_superconducting;
  const garage=ensureTrainGarage(g,u),used=ownedGarageTrainCount(g,u),purchased=dailyBlindBoxPurchasedToday('train',g,u);
  const bestText=best?`${assetCatalog[best.asset_id].name}｜鐵路營收 **+${Math.round(assetCatalog[best.asset_id].trainRevenueBonus*100)}%**`:'尚未持有列車';
  const embed=new EmbedBuilder()
    .setColor(0x7E57C2)
    .setTitle('🚆 列車盲盒｜12 輛限定列車')
    .setDescription(`${notice?`${notice}\n\n`:''}每盒：**${fmt(TRAIN_BLIND_BOX_SINGLE_PRICE)}**｜每日限購：**1 盒**\n今日狀態：**${purchased?'已購買':'尚未購買'}**（台北時間每日重置）\n\n抽到或從資產商城購買的列車會永久停入列車車庫；開始鐵路班次時，系統自動派出最高營收加成的列車，重複列車不疊加。\n\n**列車車庫**\n使用：**${used}/${garage.capacity} 格**｜最高可擴充至 **${TRAIN_GARAGE_MAX_CAPACITY} 格**\n系統配給的 ${assetCatalog[TRAIN_STARTER_ASSET_ID].name} **不占格數**。\n\n**稀有度分布**\n一般 **54%**｜稀有 **27%**｜史詩 **15%**｜傳說 **4%**\n\n**目前盲盒收藏**\n已收集：**${ownedKinds}/12 種**\n最佳列車：${bestText}\n金庫：**${fmt(balance(g,u))}**`)
    .setFooter({text:'使用下拉選單可查看每輛列車的圖片、機率與營收加成'});
  return {...assetMediaPayload(embed,'train_orbital_aurora_superconducting',showcase),components:trainBlindBoxComponents(g,u)};
}
function trainBlindBoxCatalogPayload(g,u,assetId) {
  const asset=assetCatalog[assetId];
  if(!asset||!trainBlindBoxIds.includes(assetId)) throw new Error('找不到這輛列車');
  const owned=assetQuantity(g,u,assetId);
  const embed=new EmbedBuilder()
    .setColor(trainRarityColor(asset.rarity))
    .setTitle(asset.name)
    .setDescription(`稀有度：**${asset.rarity}**\n抽取機率：**${trainBlindBoxRates[assetId]}%／每盒**\n鐵路班次營收：**+${Math.round(asset.trainRevenueBonus*100)}%**\n參考價值：**${fmt(asset.price)}**\n目前持有：**${owned} 輛**\n\n${asset.description}`);
  return {...assetMediaPayload(embed,assetId,asset),components:trainBlindBoxComponents(g,u,assetId)};
}
function trainBlindBoxResultPayload(g,u,result) {
  const counts=new Map();
  for(const assetId of result.pulls) counts.set(assetId,(counts.get(assetId)||0)+1);
  const showcaseId=[...counts.keys()].sort((a,b)=>{
    const assetA=assetCatalog[a],assetB=assetCatalog[b];
    return (trainRarityRank[assetB.rarity]||0)-(trainRarityRank[assetA.rarity]||0)||(assetB.trainRevenueBonus||0)-(assetA.trainRevenueBonus||0);
  })[0];
  const showcase=assetCatalog[showcaseId];
  const results=[...counts.entries()].map(([assetId,count])=>{
    const asset=assetCatalog[assetId];
    return `${asset.name} × **${count}**｜${asset.rarity}｜營收 +${Math.round(asset.trainRevenueBonus*100)}%`;
  }).join('\n');
  const best=bestOwnedTrain(g,u),bestAsset=best&&assetCatalog[best.asset_id];
  const embed=new EmbedBuilder()
    .setColor(trainRarityColor(showcase.rarity))
    .setTitle(showcase.rarity==='傳說'?'🌟 傳說列車出庫！':'🚆 列車盲盒開箱結果')
    .setDescription(`本次支付：**${fmt(result.total)}**\n\n${results}\n\n所有列車已加入資產收藏。\n目前最高鐵路營收加成：**${bestAsset?`${bestAsset.name}｜+${Math.round(bestAsset.trainRevenueBonus*100)}%`:'無'}**\n金庫：**${fmt(result.next)}**`)
    .setFooter({text:'鐵路班次發車時會自動使用最高加成列車；重複列車不疊加'});
  return {...assetMediaPayload(embed,showcaseId,showcase),components:trainBlindBoxComponents(g,u,showcaseId)};
}
function airlineCompany(g,u) {
  return db.prepare('SELECT * FROM airline_companies WHERE guild_id=? AND user_id=?').get(g,u)||null;
}
function airlineFlights(g,u) {
  return db.prepare('SELECT * FROM airline_flights WHERE guild_id=? AND user_id=? ORDER BY flight_slot,id').all(g,u);
}
function airlineFlightById(g,u,flightId) {
  if(!Number.isSafeInteger(flightId)||flightId<1) return null;
  return db.prepare('SELECT * FROM airline_flights WHERE id=? AND guild_id=? AND user_id=?').get(flightId,g,u)||null;
}
function firstCompletedAirlineFlight(g,u) {
  return db.prepare('SELECT * FROM airline_flights WHERE guild_id=? AND user_id=? AND completes_at<=? ORDER BY completes_at,id LIMIT 1').get(g,u,Date.now())||null;
}
function ownedAirports(g,u) {
  return airportAssetIds.filter(id=>assetQuantity(g,u,id)>0);
}
function ownedPassengerAirliners(g,u) {
  return assetsOf(g,u).map(row=>row.asset_id).filter(id=>passengerAirlinerIds.has(id));
}
function airlineAircraftAvailability(g,u,assetId,flights=airlineFlights(g,u)) {
  const owned=assetQuantity(g,u,assetId);
  const flying=flights.filter(flight=>flight.aircraft_id===assetId).length;
  return {owned,flying,available:Math.max(0,owned-flying)};
}
function nextAirlineSlotCost(company) {
  const nextSlot=Math.max(1,Number(company?.flight_slots)||1)+1;
  return nextSlot<=AIRLINE_MAX_FLIGHT_SLOTS?AIRLINE_SLOT_COSTS[nextSlot]||null:null;
}
function airlinerRevenueMultiplier(assetId) {
  const price=assetCatalog[assetId]?.price||0;
  return Math.min(1.8,1+price/10000000);
}
function airlineDurationLabel(durationMs) {
  const minutes=Math.round(durationMs/60000);
  return minutes>=60?`${minutes/60} 小時`:`${minutes} 分鐘`;
}
function enterpriseLevel(company) {
  return Math.max(1,Math.min(ENTERPRISE_MAX_LEVEL,Number(company?.company_level)||1));
}
function enterpriseRevenueMultiplier(company) {
  return 1+(enterpriseLevel(company)-1)*ENTERPRISE_REVENUE_BONUS_PER_LEVEL;
}
function nextEnterpriseUpgrade(company) {
  const level=enterpriseLevel(company),nextLevel=level+1;
  return nextLevel<=ENTERPRISE_MAX_LEVEL?{level:nextLevel,cost:ENTERPRISE_UPGRADE_COSTS[nextLevel]}:null;
}
function enterpriseTypeName(businessType) {
  if(businessType==='airline') return '航空運輸';
  return transportBusinessTypes[businessType]?.name||null;
}
function upgradeEnterprise(g,u,businessType) {
  const typeName=enterpriseTypeName(businessType);
  if(!typeName) throw new Error('找不到這個企業類型');
  db.exec('BEGIN IMMEDIATE');
  try {
    const company=businessType==='airline'
      ? db.prepare('SELECT * FROM airline_companies WHERE guild_id=? AND user_id=?').get(g,u)
      : db.prepare('SELECT * FROM transport_business_companies WHERE guild_id=? AND user_id=? AND business_type=?').get(g,u,businessType);
    if(!company) throw new Error(`請先註冊${typeName}公司`);
    const upgrade=nextEnterpriseUpgrade(company);
    if(!upgrade) throw new Error(`企業已達最高 Lv.${ENTERPRISE_MAX_LEVEL}`);
    changeBalanceUnlocked(g,u,-upgrade.cost,'enterprise_upgrade',u,`${company.company_name}｜${typeName}企業升級至 Lv.${upgrade.level}｜金幣直接回收`);
    if(businessType==='airline') {
      db.prepare('UPDATE airline_companies SET company_level=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(upgrade.level,g,u);
    } else {
      db.prepare('UPDATE transport_business_companies SET company_level=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND business_type=?').run(upgrade.level,g,u,businessType);
    }
    db.exec('COMMIT');
    const updated=businessType==='airline'?airlineCompany(g,u):businessTransportCompany(g,u,businessType);
    return {company:updated,level:upgrade.level,cost:upgrade.cost,next:balance(g,u),multiplier:enterpriseRevenueMultiplier(updated)};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function transportOperationDay() {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function transportDailyOperationCount(g,u,businessType,day=transportOperationDay()) {
  return db.prepare('SELECT operation_count FROM transport_daily_operations WHERE guild_id=? AND user_id=? AND business_type=? AND operation_day=?')
    .get(g,u,businessType,day)?.operation_count||0;
}
function transportDailyRevenueMultiplier(completedToday) {
  const reducedRuns=Math.max(0,Number(completedToday||0)-TRANSPORT_DAILY_FULL_REVENUE_RUNS+1);
  return Math.max(TRANSPORT_DAILY_MIN_REVENUE_MULTIPLIER,1-reducedRuns*TRANSPORT_DAILY_REVENUE_STEP);
}
function recordTransportDailyOperationUnlocked(g,u,businessType,day=transportOperationDay()) {
  db.prepare(`INSERT INTO transport_daily_operations(guild_id,user_id,business_type,operation_day,operation_count)
    VALUES(?,?,?,?,1)
    ON CONFLICT(guild_id,user_id,business_type,operation_day)
    DO UPDATE SET operation_count=operation_count+1,updated_at=CURRENT_TIMESTAMP`).run(g,u,businessType,day);
  return transportDailyOperationCount(g,u,businessType,day);
}
function transportBillingTable(businessType) {
  return businessType==='airline'?'airline_companies':'transport_business_companies';
}
function transportUpkeepQuote(g,u,businessType,company) {
  const level=enterpriseLevel(company),now=Date.now(),day=transportOperationDay();
  let maintenance,insurance,license,scaleText;
  if(businessType==='airline') {
    const slots=Math.max(1,Math.min(AIRLINE_MAX_FLIGHT_SLOTS,Number(company?.flight_slots)||1));
    maintenance=20_000+level*10_000+slots*10_000;
    insurance=15_000+level*5_000+slots*5_000;
    license=100_000+level*25_000+slots*25_000;
    scaleText=`Lv.${level}／${slots} 個機位`;
  } else {
    requireTransportBusinessType(businessType);
    const maintenanceBase={rail:15_000,coach:10_000,freight:20_000,shipping:25_000}[businessType];
    const licenseBase={rail:100_000,coach:80_000,freight:120_000,shipping:150_000}[businessType];
    const licenseStep={rail:20_000,coach:15_000,freight:25_000,shipping:30_000}[businessType];
    const garageCapacity=businessType==='rail'?ensureTrainGarage(g,u).capacity:1;
    const berthCapacity=businessType==='shipping'?shippingBerthStatus(g,u).capacity:1;
    const expansionCount=businessType==='rail'?garageCapacity-1:businessType==='shipping'?Math.max(0,berthCapacity-2):0;
    maintenance=Math.round(maintenanceBase*(1+(level-1)*0.35)+expansionCount*2_500);
    insurance=Math.round(maintenanceBase*0.60+maintenanceBase*(level-1)*0.20+expansionCount*1_500);
    license=licenseBase+level*licenseStep+expansionCount*10_000;
    scaleText=businessType==='rail'?`Lv.${level}／車庫 ${garageCapacity} 格`:businessType==='shipping'?`Lv.${level}／船位 ${berthCapacity} 格`:`Lv.${level}`;
  }
  if(![maintenance,insurance,license].every(Number.isSafeInteger)) throw new Error('交通事業維持費設定異常，營運已取消');
  const billingActive=Boolean(company?.upkeep_day&&company?.license_expires_at);
  const dailyDue=billingActive&&company.upkeep_day!==day;
  const licenseDue=billingActive&&Number(company.license_expires_at)<=now;
  return {
    day,now,billingActive,dailyDue,licenseDue,maintenance,insurance,license,scaleText,
    dailyTotal:maintenance+insurance,
    totalDue:(dailyDue?maintenance+insurance:0)+(licenseDue?license:0),
    licenseExpiresAt:Number(company?.license_expires_at)||now+TRANSPORT_LICENSE_TERM_MS
  };
}
function settleTransportUpkeepUnlocked(g,u,businessType,company) {
  const quote=transportUpkeepQuote(g,u,businessType,company),table=transportBillingTable(businessType);
  const where=businessType==='airline'?'guild_id=? AND user_id=?':'guild_id=? AND user_id=? AND business_type=?';
  const args=businessType==='airline'?[g,u]:[g,u,businessType];
  if(!quote.billingActive) {
    db.prepare(`UPDATE ${table} SET upkeep_day=?,license_expires_at=?,updated_at=CURRENT_TIMESTAMP WHERE ${where}`)
      .run(quote.day,quote.now+TRANSPORT_LICENSE_TERM_MS,...args);
    return {...quote,maintenancePaid:0,insurancePaid:0,licensePaid:0,totalPaid:0,graceActivated:true};
  }
  if(balance(g,u)<quote.totalDue) throw new Error(`維持費不足：本次需先支付 ${fmt(quote.totalDue)}（維修、保險與牌照）`);
  if(quote.dailyDue) {
    changeBalanceUnlocked(g,u,-quote.maintenance,'transport_maintenance',u,`${company.company_name}｜每日維修費｜${quote.scaleText}`);
    changeBalanceUnlocked(g,u,-quote.insurance,'transport_insurance',u,`${company.company_name}｜每日保險費｜${quote.scaleText}`);
    db.prepare(`UPDATE ${table} SET upkeep_day=?,updated_at=CURRENT_TIMESTAMP WHERE ${where}`).run(quote.day,...args);
  }
  if(quote.licenseDue) {
    changeBalanceUnlocked(g,u,-quote.license,'transport_license',u,`${company.company_name}｜公司牌照續期 7 天｜${quote.scaleText}`);
    db.prepare(`UPDATE ${table} SET license_expires_at=?,updated_at=CURRENT_TIMESTAMP WHERE ${where}`)
      .run(quote.now+TRANSPORT_LICENSE_TERM_MS,...args);
  }
  return {
    ...quote,
    maintenancePaid:quote.dailyDue?quote.maintenance:0,
    insurancePaid:quote.dailyDue?quote.insurance:0,
    licensePaid:quote.licenseDue?quote.license:0,
    totalPaid:quote.totalDue,
    graceActivated:false
  };
}
function transportUpkeepText(g,u,businessType,company) {
  const quote=transportUpkeepQuote(g,u,businessType,company);
  if(!quote.billingActive) return `新制寬限：首次營運啟用計費，當次不收維持費；牌照自啟用日起 7 天有效`;
  const daily=quote.dailyDue
    ? `今日待繳：維修 **${fmt(quote.maintenance)}**＋保險 **${fmt(quote.insurance)}**`
    : `今日維修與保險已繳清`;
  const license=quote.licenseDue
    ? `牌照已到期，待續期 **${fmt(quote.license)}**`
    : `牌照有效至 <t:${Math.floor(quote.licenseExpiresAt/1000)}:F>`;
  return `${daily}\n${license}｜規模：${quote.scaleText}`;
}
function normalizeAirlineName(value) {
  return String(value||'').trim().replace(/\s+/g,' ').replace(/@/g,'＠');
}
function registerAirlineCompany(g,u,name) {
  name=normalizeAirlineName(name);
  if(name.length<2||name.length>30) throw new Error('航空公司名稱必須是 2～30 個字');
  if(!ownedAirports(g,u).length) throw new Error('請先到資產商城購買一座機場');
  db.exec('BEGIN IMMEDIATE');
  try {
    if(airlineCompany(g,u)) throw new Error('你已經註冊過航空公司');
    changeBalanceUnlocked(g,u,-AIRLINE_REGISTRATION_FEE,'airline_registration',u,`註冊航空公司：${name}`);
    db.prepare('INSERT INTO airline_companies(guild_id,user_id,company_name,upkeep_day,license_expires_at) VALUES(?,?,?,?,?)')
      .run(g,u,name,transportOperationDay(),Date.now()+TRANSPORT_LICENSE_TERM_MS);
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return airlineCompany(g,u);
}
function airlineSelectionName(id,fallback='尚未選擇') {
  return assetCatalog[id]?.name||airlineRoutes[id]?.name||fallback;
}
function routeDashboardMediaPayload(embed,routeId,routes,prefix) {
  const image=routes[routeId]?.image;
  const path=image?assetPath(image):'';
  if(!image||!existsSync(path)) return {embeds:[embed],attachments:[]};
  const name=`${prefix}_${routeId}${extname(image)||'.png'}`;
  embed.setImage(`attachment://${name}`);
  return {embeds:[embed],files:[new AttachmentBuilder(path,{name})],attachments:[]};
}

function airlineDashboardEmbed(g,u,notice='') {
  const airports=ownedAirports(g,u),airliners=ownedPassengerAirliners(g,u),company=airlineCompany(g,u);
  if(!airports.length) {
    return new EmbedBuilder().setColor(0x607D8B).setTitle('🛫 航空運輸事業').setDescription(`${notice?`${notice}\n\n`:''}你目前沒有機場。\n\n請到 \`/資產商城\` 購買以下其中一座：\n${airportAssetIds.map(id=>`• ${assetCatalog[id].name}｜**${fmt(assetCatalog[id].price)}**｜營收 ×${assetCatalog[id].airlineMultiplier}`).join('\n')}\n\n購買機場後，需再支付 **${fmt(AIRLINE_REGISTRATION_FEE)}** 手續費註冊航空公司才能開啟航線。\n\n此功能已整合至 \`/交通事業\`。`);
  }
  if(!company) {
    return new EmbedBuilder().setColor(0x1565C0).setTitle('🛫 航空運輸事業').setDescription(`${notice?`${notice}\n\n`:''}你已擁有 **${airports.length} 座機場**，下一步是註冊航空公司。\n\n註冊手續費：**${fmt(AIRLINE_REGISTRATION_FEE)}**\n註冊後可選擇自己的機場、客機與航線開始營運。公司起始擁有 **1 個機位**，最多可擴充至 **${AIRLINE_MAX_FLIGHT_SLOTS} 個機位**。\n\n目前金庫：**${fmt(balance(g,u))}**`);
  }
  const flights=airlineFlights(g,u);
  const slots=Math.max(1,Math.min(AIRLINE_MAX_FLIGHT_SLOTS,Number(company.flight_slots)||1));
  const companyLevel=enterpriseLevel(company),companyMultiplier=enterpriseRevenueMultiplier(company);
  const dailyRuns=transportDailyOperationCount(g,u,'airline'),nextDailyMultiplier=transportDailyRevenueMultiplier(dailyRuns);
  const upkeepText=transportUpkeepText(g,u,'airline',company);
  const airport=assetCatalog[company.airport_id],aircraft=assetCatalog[company.aircraft_id],route=airlineRoutes[company.route_id];
  const flightText=Array.from({length:slots},(_,index)=>{
    const flight=flights.find(row=>row.flight_slot===index+1);
    if(!flight) return `**機位 #${index+1}**｜⚪ 待命中`;
    const status=Date.now()>=flight.completes_at
      ? '✅ 已抵達，可從下方選單領取營收'
      : `🛫 執飛中，<t:${Math.floor(flight.completes_at/1000)}:R> 抵達`;
    const event=transportEventById(flight.event_id);
    return `**機位 #${flight.flight_slot}**｜${status}\n└ ${airlineSelectionName(flight.aircraft_id)}｜${airlineSelectionName(flight.route_id)}｜**${fmt(flight.gross_revenue)}**${event?`\n└ ${event.emoji} ${event.name}`:''}`;
  }).join('\n');
  const routeEstimate=airport&&aircraft&&route
    ? `\n\n**目前方案試算**\n基本營收：約 **${fmt(Math.floor(route.baseRevenue*airport.airlineMultiplier*airlinerRevenueMultiplier(company.aircraft_id)*companyMultiplier*nextDailyMultiplier))}**（已套用今日第 ${dailyRuns+1} 趟 ×${nextDailyMultiplier.toFixed(2)}，另有市場需求浮動）\n營運成本：**${fmt(route.operatingCost)}**｜體力：**${route.stamina}**｜航程：**${airlineDurationLabel(route.durationMs)}**`
    : '';
  const nextCost=nextAirlineSlotCost(company);
  const slotText=nextCost?`下一機位：**${fmt(nextCost)}**`:'機位已擴充至上限';
  const nextUpgrade=nextEnterpriseUpgrade(company);
  const upgradeText=nextUpgrade?`下一級：**${fmt(nextUpgrade.cost)}**`:'已升至最高等級';
  return new EmbedBuilder().setColor(flights.some(flight=>Date.now()>=flight.completes_at)?0x35C46A:0x0288D1).setTitle(`✈️ ${company.company_name}`).setDescription(`${notice?`${notice}\n\n`:''}**企業等級**\nLv.**${companyLevel}**｜營收加成 **+${Math.round((companyMultiplier-1)*100)}%**｜${upgradeText}\n\n**維修・保險・牌照**\n${upkeepText}\n今日已派遣：**${dailyRuns} 趟**｜下一趟收益：**×${nextDailyMultiplier.toFixed(2)}**\n\n**營運配置**\n機場：${airlineSelectionName(company.airport_id)}\n客機：${airlineSelectionName(company.aircraft_id)}\n航線：${airlineSelectionName(company.route_id)}\n\n**航班與機位（${flights.length}/${slots}）**\n${flightText}${routeEstimate}\n\n持有客機種類：**${airliners.length} 種**｜${slotText}\n金庫：**${fmt(balance(g,u))}**｜體力：**${stamina(g,u)}/${staminaMax(g,u)}**`);
}
function airlineDashboardPayload(g,u,notice='') {
  return routeDashboardMediaPayload(airlineDashboardEmbed(g,u,notice),airlineCompany(g,u)?.route_id,airlineRoutes,'airline_map');
}
function airlineDashboardComponents(g,u) {
  const airports=ownedAirports(g,u),company=airlineCompany(g,u);
  const homeButton=()=>new ButtonBuilder().setCustomId(`transport_hub_home:${u}`).setLabel('交通事業首頁').setEmoji('🧭').setStyle(ButtonStyle.Secondary);
  if(!airports.length) return [new ActionRowBuilder().addComponents(homeButton())];
  if(!company) {
    return [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`airline_register:${u}`).setLabel(`註冊航空公司｜${fmt(AIRLINE_REGISTRATION_FEE)}`).setEmoji('🏢').setStyle(ButtonStyle.Success),
      homeButton()
    )];
  }
  const rows=[],airliners=ownedPassengerAirliners(g,u),flights=airlineFlights(g,u);
  const slots=Math.max(1,Math.min(AIRLINE_MAX_FLIGHT_SLOTS,Number(company.flight_slots)||1));
  rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`airline_airport:${u}`).setPlaceholder('選擇營運機場').addOptions(airports.map(id=>({
    label:assetCatalog[id].name.slice(0,100),value:id,description:`第 ${assetCatalog[id].airportTier} 級｜航線營收 ×${assetCatalog[id].airlineMultiplier}`,default:company.airport_id===id
  })))));
  if(airliners.length) rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`airline_aircraft:${u}`).setPlaceholder('選擇自己的客機').addOptions(airliners.slice(0,25).map(id=>{
    const availability=airlineAircraftAvailability(g,u,id,flights);
    return {
      label:assetCatalog[id].name.slice(0,100),value:id,
      description:`可用 ${availability.available}/${availability.owned}｜執飛 ${availability.flying}｜營收 ×${airlinerRevenueMultiplier(id).toFixed(2)}`,
      default:company.aircraft_id===id
    };
  }))));
  rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`airline_route:${u}`).setPlaceholder('選擇要經營的航線').addOptions(Object.entries(airlineRoutes).map(([id,route])=>({
    label:route.name.slice(0,100),value:id,description:`機場 Lv.${route.minTier}｜${airlineDurationLabel(route.durationMs)}｜成本 ${fmt(route.operatingCost)}`,default:company.route_id===id
  })))));
  const readyFlights=flights.filter(flight=>Date.now()>=flight.completes_at);
  if(readyFlights.length) rows.push(new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`airline_claim_select:${u}`).setPlaceholder('選擇已抵達航班並領取營收').addOptions(readyFlights.slice(0,25).map(flight=>({
      label:`機位 #${flight.flight_slot}｜${airlineSelectionName(flight.route_id)}`.slice(0,100),
      value:String(flight.id),
      description:`${airlineSelectionName(flight.aircraft_id)}｜可領 ${fmt(flight.gross_revenue)}`.slice(0,100)
    })))
  ));
  const availability=company.aircraft_id?airlineAircraftAvailability(g,u,company.aircraft_id,flights):{available:0};
  const route=airlineRoutes[company.route_id],airport=assetCatalog[company.airport_id];
  const validConfiguration=airports.includes(company.airport_id)&&airliners.includes(company.aircraft_id)&&availability.available>0&&route&&airport?.airportTier>=route.minTier;
  const nextCost=nextAirlineSlotCost(company);
  const nextUpgrade=nextEnterpriseUpgrade(company);
  const actionButtons=[
    new ButtonBuilder().setCustomId(`airline_start:${u}`).setLabel('派遣新航班').setEmoji('🛫').setStyle(ButtonStyle.Primary).setDisabled(flights.length>=slots||!validConfiguration),
    new ButtonBuilder().setCustomId(`airline_buy_slot:${u}`).setLabel(nextCost?`購買機位｜${fmt(nextCost)}`:'機位已達上限').setEmoji('➕').setStyle(ButtonStyle.Success).setDisabled(!nextCost),
    new ButtonBuilder().setCustomId(`enterprise_upgrade:${u}:airline`).setLabel(nextUpgrade?`企業 Lv.${nextUpgrade.level}｜${fmt(nextUpgrade.cost)}`:'企業已滿級').setEmoji('🏢').setStyle(ButtonStyle.Success).setDisabled(!nextUpgrade),
    new ButtonBuilder().setCustomId(`airline_refresh:${u}`).setLabel('重新整理').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
    homeButton()
  ];
  rows.push(new ActionRowBuilder().addComponents(actionButtons));
  return rows;
}
function updateAirlineSelection(g,u,column,value) {
  const allowed={airport_id:airportAssetIds.includes(value),aircraft_id:passengerAirlinerIds.has(value),route_id:Object.hasOwn(airlineRoutes,value)};
  if(!Object.hasOwn(allowed,column)||!allowed[column]) throw new Error('無效的航空營運選項');
  if(column==='airport_id'&&assetQuantity(g,u,value)<1) throw new Error('你沒有這座機場');
  if(column==='aircraft_id'&&assetQuantity(g,u,value)<1) throw new Error('你沒有這架客機');
  if(!airlineCompany(g,u)) throw new Error('請先註冊航空公司');
  db.prepare(`UPDATE airline_companies SET ${column}=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?`).run(value,g,u);
}
const transportRandomEvents=[
  {id:'tailwind',emoji:'🌬️',name:'順風加速',text:'天候與路況都很理想，行程更快、載運效率提高。',revenueMultiplier:1.15,durationMultiplier:0.90},
  {id:'vip_contract',emoji:'💼',name:'VIP 加急合約',text:'臨時接到高價企業與 VIP 客戶的加急委託。',revenueMultiplier:1.25},
  {id:'smart_dispatch',emoji:'🛰️',name:'智慧調度成功',text:'系統找出更省油的調度方案，降低本次營運成本。',operatingCostMultiplier:0.82},
  {id:'festival_travel_boom',emoji:'🎉',name:'節慶旅運熱潮',text:'大型節慶帶來額外旅客，班次幾乎滿載，票務營收上升。',businessTypes:['airline','rail','coach'],revenueMultiplier:1.20},
  {id:'bulk_freight_contract',emoji:'📑',name:'國際大宗訂單',text:'企業臨時追加大批貨運委託，本次載運收益明顯提高。',businessTypes:['freight','shipping'],revenueMultiplier:1.22},
  {id:'green_transport_subsidy',emoji:'🌱',name:'綠色營運補助',text:'節能營運表現優良，獲得政府補助抵扣本次能源與調度成本。',operatingCostMultiplier:0.86},
  {id:'safety_inspection',emoji:'🛠️',name:'臨時安全檢查',text:'主管機關要求加做安全檢查，行程延長且收益略受影響。',revenueMultiplier:0.90,durationMultiplier:1.20},
  {id:'staff_strike',emoji:'📣',name:'員工罷工',text:'輪班人員集體停工，必須支付協調費才能讓本次任務出發。',requiresResolution:true},
  {id:'extreme_weather',emoji:'⛈️',name:'極端天候',text:'暴雨、強風與低能見度迫使班次降速，部分訂單取消。',revenueMultiplier:0.78,durationMultiplier:1.35},
  {id:'fuel_price_spike',emoji:'⛽',name:'燃料價格暴漲',text:'臨時燃料與能源附加費上升，本次營運成本增加。',operatingCostMultiplier:1.32},
  {id:'mechanical_failure',emoji:'🔧',name:'機件臨時故障',text:'出發前發現關鍵零件異常，緊急維修增加成本並延誤行程。',operatingCostMultiplier:1.22,durationMultiplier:1.25},
  {id:'passenger_claim',emoji:'🧾',name:'旅客服務賠償',text:'班次服務發生爭議，公司須退款及發放補償，實收營收下降。',businessTypes:['airline','rail','coach'],revenueMultiplier:0.82},
  {id:'cargo_damage',emoji:'📦',name:'貨物破損理賠',text:'部分貨物在裝卸過程受損，理賠金將從本次營收扣除。',businessTypes:['freight','shipping'],revenueMultiplier:0.72},
  {id:'road_closure',emoji:'🚧',name:'道路臨時封閉',text:'主要幹道施工封閉，車隊必須繞道並支付額外通行成本。',businessTypes:['coach','freight'],operatingCostMultiplier:1.12,durationMultiplier:1.30},
  {id:'signal_failure',emoji:'🚦',name:'鐵路號誌故障',text:'號誌系統異常導致列車限速，部分旅客辦理退票。',businessTypes:['rail'],revenueMultiplier:0.88,durationMultiplier:1.38},
  {id:'port_congestion',emoji:'⚓',name:'港口嚴重壅塞',text:'泊位與裝卸設備滿載，船舶須在錨地等待才能靠港。',businessTypes:['shipping'],revenueMultiplier:0.90,durationMultiplier:1.45}
];
const transportEventById=id=>transportRandomEvents.find(event=>event.id===id)||null;
function rollTransportRandomEvent(businessType,random=Math.random) {
  if(random()>=0.45) return null;
  const candidates=transportRandomEvents.filter(event=>!event.businessTypes||event.businessTypes.includes(businessType));
  return candidates[Math.floor(random()*candidates.length)];
}
function activeTransportIncident(g,u,businessType) {
  const row=db.prepare('SELECT * FROM transport_incidents WHERE guild_id=? AND user_id=? AND business_type=?').get(g,u,businessType)||null;
  if(row&&Date.now()>=row.expires_at) {
    db.prepare('DELETE FROM transport_incidents WHERE guild_id=? AND user_id=? AND business_type=?').run(g,u,businessType);
    return null;
  }
  return row;
}
function prepareTransportRandomEvent(g,u,businessType,route,{random=Math.random}={}) {
  const pending=activeTransportIncident(g,u,businessType);
  if(pending) return {requiresStrikeResolution:true,event:transportEventById(pending.event_id),incident:pending};
  const event=rollTransportRandomEvent(businessType,random);
  if(!event?.requiresResolution) return {event,incident:null,requiresStrikeResolution:false};
  const fee=Math.max(50000,Math.round(route.operatingCost*0.60));
  const incident={guildId:g,userId:u,businessType,routeId:route.id||'',eventId:event.id,resolutionFee:fee,expiresAt:Date.now()+15*60*1000};
  db.prepare(`INSERT INTO transport_incidents(guild_id,user_id,business_type,route_id,event_id,resolution_fee,created_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?)`).run(g,u,businessType,incident.routeId,event.id,fee,Date.now(),incident.expiresAt);
  return {requiresStrikeResolution:true,event,incident};
}
function resolveTransportStrike(g,u,businessType) {
  const incident=activeTransportIncident(g,u,businessType),event=incident&&transportEventById(incident.event_id);
  if(!incident||event?.id!=='staff_strike') throw new Error('目前沒有待處理的員工罷工事件。');
  db.exec('BEGIN IMMEDIATE');
  try {
    changeBalanceUnlocked(g,u,-incident.resolution_fee,'transport_strike_resolution',u,`${transportBusinessTypes[businessType]?.name||'航空'}｜員工罷工協調費`);
    db.prepare('DELETE FROM transport_incidents WHERE guild_id=? AND user_id=? AND business_type=?').run(g,u,businessType);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return {event,incident};
}
function transportStrikeEmbed(g,u,businessType,incident) {
  const type=businessType==='airline'?{emoji:'✈️',name:'航空運輸'}:transportBusinessTypes[businessType];
  return new EmbedBuilder().setColor(0xD94A4A).setTitle('📣 交通事業突發事件｜員工罷工')
    .setDescription(`${type?.emoji||'🚉'} **${type?.name||'交通事業'}** 的輪班人員集體停工，本次任務尚未扣除營運成本或體力。\n\n支付 **${fmt(incident.resolution_fee||incident.resolutionFee)}** 協調費後，系統會立即以原本配置派遣本次任務。\n\n事件將於 <t:${Math.floor((incident.expires_at||incident.expiresAt)/1000)}:R> 失效；逾時後可重新嘗試派遣。\n目前金庫：**${fmt(balance(g,u))}**`)
    .setFooter({text:'協調費會進入賭場中央寶庫，不會自動扣款。'});
}
function transportStrikeComponents(u,businessType,incident) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`transport_strike_pay:${u}:${businessType}`).setLabel(`支付協調費｜${fmt(incident.resolution_fee||incident.resolutionFee)}`).setEmoji('🤝').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(businessType==='airline'?`airline_refresh:${u}`:`transport_refresh:${u}:${businessType}`).setLabel('暫不處理').setEmoji('⏳').setStyle(ButtonStyle.Secondary)
  )];
}
function transportOperationStartedNotice(result,businessType) {
  const eventNotice=result.event?`\n${result.event.emoji} 突發事件：**${result.event.name}**｜${result.event.text}\n事件影響：**${transportEventEffectText(result.event)}**`:'';
  const upkeepNotice=result.upkeep.graceActivated
    ? '\n🆕 維持費新制寬限已啟用，本次免收；牌照 7 天後續期。'
    : result.upkeep.totalPaid>0?`\n🧾 本次另繳維修／保險／牌照：**${fmt(result.upkeep.totalPaid)}**`:'';
  if(businessType==='airline') {
    return `🛫 **機位 #${result.flightSlot}｜${result.route.name} 已起飛！**\n客機：${result.aircraft.name}\n已支付營運成本：**${fmt(result.operatingCost)}**｜消耗體力：**${result.staminaUsed}**\n今日第 **${result.dailyRunNumber}** 趟｜收益係數：**×${result.dailyMultiplier.toFixed(2)}**${eventNotice}${upkeepNotice}\n抵達時間：<t:${Math.floor(result.completesAt/1000)}:F>（<t:${Math.floor(result.completesAt/1000)}:R>）`;
  }
  const vehicleText=result.vehicle?`\n事業載具：${transportBusinessVehicleName(result.vehicle)}${result.vehicle.bonus?`｜營收 **+${Math.round(result.vehicle.bonus*100)}%**`:''}`:'';
  return `${result.type.emoji} **${result.route.name} 已開始營運！**\n場站：${result.station.name}${vehicleText}\n已支付營運成本：**${fmt(result.operatingCost)}**｜消耗體力：**${result.staminaUsed}**\n今日第 **${result.dailyRunNumber}** 趟｜收益係數：**×${result.dailyMultiplier.toFixed(2)}**${eventNotice}${upkeepNotice}\n完成時間：<t:${Math.floor(result.completesAt/1000)}:F>（<t:${Math.floor(result.completesAt/1000)}:R>）`;
}
function transportEventEffectText(event) {
  if(event?.requiresResolution) return '支付協調費後恢復正常營運';
  const effects=[];
  if(event?.revenueMultiplier&&event.revenueMultiplier!==1) effects.push(`營收 ${event.revenueMultiplier>1?'+':''}${Math.round((event.revenueMultiplier-1)*100)}%`);
  if(event?.operatingCostMultiplier&&event.operatingCostMultiplier!==1) effects.push(`營運成本 ${event.operatingCostMultiplier>1?'+':''}${Math.round((event.operatingCostMultiplier-1)*100)}%`);
  if(event?.durationMultiplier&&event.durationMultiplier!==1) effects.push(`時間 ${event.durationMultiplier>1?'+':''}${Math.round((event.durationMultiplier-1)*100)}%`);
  return effects.join('｜')||'沒有額外影響';
}
function startAirlineFlight(g,u,{skipRandomEvent=false,resolvedEvent=null}={}) {
  const company=airlineCompany(g,u);
  if(!company) throw new Error('請先註冊航空公司');
  const flights=airlineFlights(g,u);
  const slots=Math.max(1,Math.min(AIRLINE_MAX_FLIGHT_SLOTS,Number(company.flight_slots)||1));
  if(flights.length>=slots) throw new Error(`目前 ${slots} 個機位都在使用中，請等待航班抵達或購買額外機位`);
  const airport=assetCatalog[company.airport_id],aircraft=assetCatalog[company.aircraft_id],route=airlineRoutes[company.route_id];
  if(!airport||!airportAssetIds.includes(company.airport_id)||assetQuantity(g,u,company.airport_id)<1) throw new Error('請先選擇自己持有的機場');
  if(!aircraft||!passengerAirlinerIds.has(company.aircraft_id)||assetQuantity(g,u,company.aircraft_id)<1) throw new Error('請先選擇自己持有的客機');
  if(airlineAircraftAvailability(g,u,company.aircraft_id,flights).available<1) throw new Error('這款客機目前全部執飛中；請改選其他客機，或再購買一架同型客機');
  if(!route) throw new Error('請先選擇航線');
  if(airport.airportTier<route.minTier) throw new Error(`${route.name} 需要第 ${route.minTier} 級機場，目前選擇的機場無法開航`);
  if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前無法管理航空公司');
  const staminaUsed=staminaCost(g,u,route.stamina),currentStamina=stamina(g,u);
  if(currentStamina<staminaUsed) throw new Error(`體力不足，需要 ${staminaUsed} 點`);
  const eventDecision=skipRandomEvent
    ? {event:resolvedEvent,requiresStrikeResolution:false,incident:null}
    : prepareTransportRandomEvent(g,u,'airline',route);
  if(eventDecision.requiresStrikeResolution) return {requiresStrikeResolution:true,event:eventDecision.event,incident:eventDecision.incident};
  const event=eventDecision.event;
  const dailyRuns=transportDailyOperationCount(g,u,'airline'),dailyMultiplier=transportDailyRevenueMultiplier(dailyRuns);
  const operatingCost=Math.floor(route.operatingCost*(event?.operatingCostMultiplier||1));
  const upkeepQuote=transportUpkeepQuote(g,u,'airline',company),requiredFunds=operatingCost+upkeepQuote.totalDue;
  if(balance(g,u)<requiredFunds) throw new Error(`營運資金不足，需要 ${fmt(requiredFunds)}（含本次到期維持費 ${fmt(upkeepQuote.totalDue)}）`);
  const demandMultiplier=0.90+Math.random()*0.21;
  const baseGrossRevenue=Math.floor(route.baseRevenue*airport.airlineMultiplier*airlinerRevenueMultiplier(company.aircraft_id)*enterpriseRevenueMultiplier(company)*dailyMultiplier*demandMultiplier*(1+petBonus(g,u,'transport')));
  const grossRevenue=Math.floor(baseGrossRevenue*(event?.revenueMultiplier||1));
  const startedAt=Date.now(),completesAt=startedAt+Math.floor(route.durationMs*(event?.durationMultiplier||1));
  const flightSlot=Array.from({length:slots},(_,index)=>index+1).find(slot=>!flights.some(flight=>flight.flight_slot===slot));
  let flightId=0;
  let upkeep;
  db.exec('BEGIN IMMEDIATE');
  try {
    upkeep=settleTransportUpkeepUnlocked(g,u,'airline',company);
    changeBalanceUnlocked(g,u,-operatingCost,'airline_operation',u,`${company.company_name}｜${route.name} 營運成本`);
    db.prepare('UPDATE player_stats SET stamina=stamina-? WHERE guild_id=? AND user_id=?').run(staminaUsed,g,u);
    const inserted=db.prepare('INSERT INTO airline_flights(guild_id,user_id,flight_slot,airport_id,aircraft_id,route_id,gross_revenue,operating_cost,event_id,started_at,completes_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(g,u,flightSlot,company.airport_id,company.aircraft_id,company.route_id,grossRevenue,operatingCost,event?.id||null,startedAt,completesAt);
    recordTransportDailyOperationUnlocked(g,u,'airline');
    flightId=Number(inserted.lastInsertRowid);
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return {company,airport,aircraft,route,event,operatingCost,grossRevenue,staminaUsed,startedAt,completesAt,flightId,flightSlot,dailyRunNumber:dailyRuns+1,dailyMultiplier,upkeep};
}
function buyAdditionalAirlineSlot(g,u) {
  const company=airlineCompany(g,u);
  if(!company) throw new Error('請先註冊航空公司');
  const cost=nextAirlineSlotCost(company);
  if(!cost) throw new Error(`航空公司最多只能擁有 ${AIRLINE_MAX_FLIGHT_SLOTS} 個機位`);
  if(balance(g,u)<cost) throw new Error(`金庫不足，購買下一個機位需要 ${fmt(cost)}`);
  db.exec('BEGIN IMMEDIATE');
  try {
    changeBalanceUnlocked(g,u,-cost,'airline_slot',u,`${company.company_name}｜購買第 ${Number(company.flight_slots||1)+1} 個機位`);
    db.prepare('UPDATE airline_companies SET flight_slots=flight_slots+1,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(g,u);
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
  const updated=airlineCompany(g,u);
  return {cost,slots:updated.flight_slots,next:balance(g,u)};
}
function claimAirlineRevenue(g,u,flightId) {
  const company=airlineCompany(g,u),flight=airlineFlightById(g,u,flightId);
  if(!flight) throw new Error('目前沒有可結算的航班');
  if(Date.now()<flight.completes_at) throw new Error('航班尚未抵達，請稍後再領取營收');
  db.exec('BEGIN IMMEDIATE');
  try {
    const next=changeBalanceUnlocked(g,u,flight.gross_revenue,'airline_revenue',u,`${company?.company_name||'航空公司'}｜${airlineSelectionName(flight.route_id)} 航線營收`);
    db.prepare('DELETE FROM airline_flights WHERE id=? AND guild_id=? AND user_id=?').run(flight.id,g,u);
    db.exec('COMMIT');
    return {flight,next,profit:flight.gross_revenue-flight.operating_cost};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
let airlineCompletionNotificationRunning=false;
async function notifyCompletedAirlineFlights() {
  if(airlineCompletionNotificationRunning) return;
  airlineCompletionNotificationRunning=true;
  try {
    const completedFlights=db.prepare(`
      SELECT flight.*,company.company_name
      FROM airline_flights flight
      LEFT JOIN airline_companies company
        ON company.guild_id=flight.guild_id AND company.user_id=flight.user_id
      WHERE flight.completes_at<=?
        AND (flight.dm_notified_at IS NULL OR flight.channel_notified_at IS NULL)
      ORDER BY flight.completes_at
    `).all(Date.now());
    for(const flight of completedFlights) {
      const companyName=flight.company_name||'航空公司';
      const routeName=airlineSelectionName(flight.route_id);
      const airportName=airlineSelectionName(flight.airport_id);
      const aircraftName=airlineSelectionName(flight.aircraft_id);
      const profit=flight.gross_revenue-flight.operating_cost;
      const completedTimestamp=Math.floor(flight.completes_at/1000);
      if(flight.dm_notified_at===null) {
        try {
          const user=await client.users.fetch(flight.user_id);
          await user.send({
            embeds:[new EmbedBuilder()
              .setColor(0x35C46A)
              .setTitle('✈️ 航線行程已完成')
              .setDescription(`你的機位 #${flight.flight_slot} 航班已安全抵達目的地！\n\n請回到伺服器使用 \`/交通事業\` 開啟航空運輸面板，領取本次航線營收。`)
              .addFields(
                {name:'🏢 航空公司',value:companyName,inline:false},
                {name:'🗺️ 完成航線',value:routeName,inline:true},
                {name:'🛫 營運機場',value:airportName,inline:true},
                {name:'✈️ 執飛客機',value:aircraftName,inline:false},
                {name:'💰 可領營收',value:fmt(flight.gross_revenue),inline:true},
                {name:'📈 本航班淨收益',value:fmt(profit),inline:true},
                {name:'🕒 完成時間',value:`<t:${completedTimestamp}:F>`,inline:false}
              )
              .setFooter({text:'營收需由玩家在交通事業的航空運輸面板中手動領取'})
              .setTimestamp(new Date(flight.completes_at))],
            allowedMentions:{parse:[]}
          });
          db.prepare('UPDATE airline_flights SET dm_notified_at=? WHERE id=?')
            .run(Date.now(),flight.id);
        } catch(error) {
          const errorCode=Number(error?.code||error?.rawError?.code||0);
          if(errorCode===50007) {
            db.prepare('UPDATE airline_flights SET dm_notified_at=-1 WHERE id=?')
              .run(flight.id);
            console.warn(`航線完成私訊無法送達（玩家關閉私訊） guild=${flight.guild_id} user=${flight.user_id}`);
          } else {
            console.error(`航線完成私訊失敗 guild=${flight.guild_id} user=${flight.user_id}: ${error.message}`);
          }
        }
      }
      if(flight.channel_notified_at===null) {
        try {
          const channel=await client.channels.fetch(AIRLINE_COMPLETION_CHANNEL_ID);
          if(!channel?.isTextBased()||typeof channel.send!=='function') throw new Error('指定的航線完成頻道不是可發送訊息的文字頻道');
          const message=await channel.send({
            embeds:[new EmbedBuilder()
              .setColor(0x0288D1)
              .setTitle('📡 航線完成推播')
              .setDescription(`玩家 <@${flight.user_id}> 的機位 #${flight.flight_slot} 航空行程已完成，航班已安全抵達。`)
              .addFields(
                {name:'🏢 航空公司',value:companyName,inline:false},
                {name:'🗺️ 完成航線',value:routeName,inline:true},
                {name:'👤 航線擁有者',value:`<@${flight.user_id}>`,inline:true},
                {name:'🛫 營運機場',value:airportName,inline:false},
                {name:'✈️ 執飛客機',value:aircraftName,inline:false},
                {name:'💰 可領營收',value:fmt(flight.gross_revenue),inline:true},
                {name:'📈 本航班淨收益',value:fmt(profit),inline:true},
                {name:'🕒 完成時間',value:`<t:${completedTimestamp}:F>`,inline:false}
              )
              .setTimestamp(new Date(flight.completes_at))],
            allowedMentions:{parse:[]}
          });
          if(channel.type===ChannelType.GuildAnnouncement) {
            try { await message.crosspost(); }
            catch(error) { console.error(`航線完成公告發布失敗 channel=${AIRLINE_COMPLETION_CHANNEL_ID}: ${error.message}`); }
          }
          db.prepare('UPDATE airline_flights SET channel_notified_at=? WHERE id=?')
            .run(Date.now(),flight.id);
        } catch(error) {
          console.error(`航線完成頻道推播失敗 channel=${AIRLINE_COMPLETION_CHANNEL_ID} guild=${flight.guild_id} user=${flight.user_id}: ${error.message}`);
        }
      }
    }
  } catch(error) {
    console.error(`檢查航線完成通知失敗：${error.message}`);
  } finally {
    airlineCompletionNotificationRunning=false;
  }
}
function ownedTransportStations(g,u) {
  return transportStationIds.filter(id=>assetQuantity(g,u,id)>0);
}
function normalizeTransportCompanyName(value) {
  return String(value||'').trim().replace(/\s+/g,' ').replace(/@/g,'＠');
}
function transportSelectionName(id,fallback='尚未選擇') {
  return assetCatalog[id]?.name||transportRoutes[id]?.name||fallback;
}
function transportNetworkMeter(value,total=5) {
  const filled=Math.max(0,Math.min(total,Math.round(value)));
  return `${'▰'.repeat(filled)}${'▱'.repeat(total-filled)}`;
}
function transportNetworkSnapshot(g,u) {
  const airline=airlineCompany(g,u),flights=airlineFlights(g,u);
  const groundTypes=['rail','coach','freight','shipping'];
  const groundCompanies=groundTypes.map(type=>businessTransportCompany(g,u,type)).filter(Boolean);
  const groundOperations=groundTypes.map(type=>businessTransportOperation(g,u,type)).filter(Boolean);
  const allOperations=[...flights,...groundOperations];
  const active=allOperations.filter(operation=>Date.now()<operation.completes_at).length;
  const ready=allOperations.filter(operation=>Date.now()>=operation.completes_at).length;
  const companies=[airline,...groundCompanies].filter(Boolean);
  const totalLevel=companies.reduce((total,company)=>total+enterpriseLevel(company),0);
  const infrastructure=ownedAirports(g,u).length+ownedTransportStations(g,u).length;
  const signal=ready?`🟡 **有 ${ready} 筆營收待收**`:(active?`🟢 **${active} 條任務正在執行**`:'⚪ **全網待命，可立即派遣**');
  const directive=ready?'優先領取已完成的營收，再調度下一班。':active?'可檢視各事業的抵達時間，或預先規劃下一條路線。':companies.length?'選擇一個已註冊事業，確認配置後開始派遣。':'先取得場站並註冊第一間交通公司，建立你的營運網。';
  return {active,ready,companies:companies.length,totalLevel,infrastructure,signal,directive,networkMeter:transportNetworkMeter(companies.length)};
}
function transportHubEmbed(g,u,notice='') {
  const airline=airlineCompany(g,u),flights=airlineFlights(g,u);
  const airports=ownedAirports(g,u),airliners=ownedPassengerAirliners(g,u);
  ensureStarterTrain(g,u);
  const stations=ownedTransportStations(g,u),bestTrain=bestOwnedTrain(g,u),bestTrainAsset=bestTrain&&assetCatalog[bestTrain.asset_id];
  const coachKinds=assetsOf(g,u).filter(row=>coachAssetIds.includes(row.asset_id)&&row.quantity>0).length;
  const shipBlindKinds=assetsOf(g,u).filter(row=>shippingBlindBoxIds.includes(row.asset_id)&&row.quantity>0).length;
  const garage=ensureTrainGarage(g,u),trainKinds=ownedBlindBoxTrainRows(g,u).filter(row=>row.quantity>0).length;
  const shipStatus=shippingBerthStatus(g,u);
  const snapshot=transportNetworkSnapshot(g,u);
  const airlineStatus=airline
    ? `公司：**${airline.company_name}**\n機場：**${airports.length} 座**｜客機種類：**${airliners.length} 種**\n航班：**${flights.length}/${Math.max(1,Number(airline.flight_slots)||1)} 個機位使用中**`
    : `尚未註冊航空公司\n持有機場：**${airports.length} 座**｜客機種類：**${airliners.length} 種**`;
  const groundStatus=['rail','coach','freight','shipping'].map(type=>transportBusinessStatus(g,u,type)).join('\n');
  return new EmbedBuilder()
    .setColor(0x0D47A1)
    .setTitle('🧭 交通事業營運總部')
    .setAuthor({name:'MACAU TRANSIT COMMAND // LIVE NETWORK'})
    .setDescription(`${notice?`${notice}\n\n`:''}${snapshot.signal}\n${snapshot.directive}\n\n**網路規模**\n${snapshot.networkMeter}｜已註冊 **${snapshot.companies}/5** 間公司｜集團總等級 **Lv.${snapshot.totalLevel}**｜場站／機場 **${snapshot.infrastructure} 座**\n\n**✈️ 航空運輸**\n${airlineStatus}\n\n**🚉 陸路・船運**\n${groundStatus}\n\n**🚆 列車車庫・每日盲盒**\n盲盒收藏：**${trainKinds}/12 種**｜車庫：**${ownedGarageTrainCount(g,u)}/${garage.capacity} 格**｜最高鐵路營收加成：**${bestTrainAsset?`+${Math.round(bestTrainAsset.trainRevenueBonus*100)}%`:'尚未持有'}**\n商城另有 **5 款列車**可直接購買。\n\n**🚌 客運車隊・每日盲盒**\n已收藏：**${coachKinds}/20 款**｜商城直購 **10 款**、每日客運盲盒 **10 款**；配置巴士可提高城際客運營收。\n\n**⚓ 海上船運・碼頭船位**\n碼頭：**${shipStatus.docks.length} 座**｜停泊船舶：**${shipStatus.vessels}/${shipStatus.capacity} 艘**${shipStatus.overCapacity?`｜⚠️ 舊有船舶超出新船位 ${shipStatus.overCapacity} 艘，仍可使用但無法再購入`:' '}\n商城直購 **10 艘**、每日船運盲盒 **10 艘**（已收集 **${shipBlindKinds}/10 種**）；最高提供 **+48%** 船運營收。可至 \`/資產商城\` 購買碼頭與船位擴建。\n\n持有交通場站：**${stations.length} 座**｜金庫：**${fmt(balance(g,u))}**｜體力：**${stamina(g,u)}/${staminaMax(g,u)}**`)
    .addFields(
      {name:'🛰️ 即時調度',value:`執行中 **${snapshot.active}**｜待收 **${snapshot.ready}**`,inline:true},
      {name:'🎯 指揮優先度',value:snapshot.ready?'收取營收':'部署下一班',inline:true},
      {name:'💼 集團評級',value:snapshot.companies>=5?'全線營運':'持續擴張',inline:true}
    )
    .setFooter({text:'公開面板｜只有事業擁有者可操作｜最後一次操作 3 分鐘後自動刪除'});
}
function transportHubComponents(g,u) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`transport_hub_airline:${u}`).setLabel('航空運輸').setEmoji('✈️').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`transport_hub_ground:${u}`).setLabel('陸路・船運').setEmoji('⚓').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`transport_hub_train_box:${u}`).setLabel('列車車庫・盲盒').setEmoji('🚆').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`transport_hub_coach_box:${u}`).setLabel('客運盲盒').setEmoji('🚌').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`transport_hub_shipping_box:${u}`).setLabel('船運盲盒').setEmoji('⚓').setStyle(ButtonStyle.Secondary)
  )];
}
function requireTransportBusinessType(businessType) {
  if(!transportBusinessTypes[businessType]) throw new Error('找不到這個交通事業類型');
  return businessType;
}
function businessTransportCompany(g,u,businessType) {
  requireTransportBusinessType(businessType);
  return db.prepare('SELECT * FROM transport_business_companies WHERE guild_id=? AND user_id=? AND business_type=?').get(g,u,businessType)||null;
}
function businessTransportOperation(g,u,businessType) {
  requireTransportBusinessType(businessType);
  return db.prepare('SELECT * FROM transport_business_operations WHERE guild_id=? AND user_id=? AND business_type=?').get(g,u,businessType)||null;
}
function ownedTransportBusinessStations(g,u,businessType) {
  requireTransportBusinessType(businessType);
  return transportStationIds.filter(id=>assetCatalog[id]?.transportType===businessType&&assetQuantity(g,u,id)>0);
}
function registerTransportBusinessCompany(g,u,businessType,name) {
  requireTransportBusinessType(businessType);
  name=normalizeTransportCompanyName(name);
  if(name.length<2||name.length>30) throw new Error('公司行號名稱必須是 2～30 個字');
  const stations=ownedTransportBusinessStations(g,u,businessType);
  if(!stations.length) throw new Error(`請先到資產商城購買${transportBusinessTypes[businessType].stationLabel}`);
  db.exec('BEGIN IMMEDIATE');
  try {
    if(businessTransportCompany(g,u,businessType)) throw new Error(`你已經註冊過${transportBusinessTypes[businessType].name}公司行號`);
    changeBalanceUnlocked(g,u,-TRANSPORT_REGISTRATION_FEE,'transport_registration',u,`註冊${transportBusinessTypes[businessType].name}公司行號：${name}`);
    db.prepare('INSERT INTO transport_business_companies(guild_id,user_id,business_type,company_name,station_id,upkeep_day,license_expires_at) VALUES(?,?,?,?,?,?,?)')
      .run(g,u,businessType,name,stations[0],transportOperationDay(),Date.now()+TRANSPORT_LICENSE_TERM_MS);
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
  if(businessType==='rail') ensureStarterTrain(g,u);
  const registered=businessTransportCompany(g,u,businessType);
  selectedTransportBusinessVehicle(g,u,businessType,registered);
  return registered;
}
function transportBusinessStatus(g,u,businessType) {
  const type=transportBusinessTypes[businessType],stations=ownedTransportBusinessStations(g,u,businessType);
  const company=businessTransportCompany(g,u,businessType),operation=businessTransportOperation(g,u,businessType);
  if(!stations.length) return `${type.emoji} **${type.name}**｜尚未持有${type.stationLabel}`;
  if(!company) return `${type.emoji} **${type.name}**｜持有${type.stationLabel}，尚未註冊公司`;
  const status=operation?(Date.now()>=operation.completes_at?'🟡 收益待收':'🟢 車隊執行中'):'⚪ 待命可派遣';
  return `${type.emoji} **${type.name}**｜${company.company_name} Lv.${enterpriseLevel(company)}｜${status}`;
}
function transportGroundOverviewEmbed(g,u,notice='') {
  ensureStarterTrain(g,u);
  const snapshot=transportNetworkSnapshot(g,u);
  return new EmbedBuilder()
    .setColor(0x2E7D32)
    .setTitle('🚉 陸路・海上交通事業')
    .setAuthor({name:'LAND & MARITIME OPERATIONS // DISPATCH BOARD'})
    .setDescription(`${notice?`${notice}\n\n`:''}${snapshot.signal}\n\n火車、客運、貨運與船運為四間獨立公司，各自支付註冊手續費並保存營運進度；可同時派遣，互不占用彼此的行程。\n\n${['rail','coach','freight','shipping'].map(type=>transportBusinessStatus(g,u,type)).join('\n\n')}\n\n🚦 進入事業面板後可在「事業載具」欄位選擇本次使用的列車、巴士、卡車或船舶；未曾選擇時會預設最高加成載具。客運、貨運與船運沒有專屬載具時，會使用系統基礎車隊／船隊。\n\n註冊費：**${fmt(TRANSPORT_REGISTRATION_FEE)}／間**｜金庫：**${fmt(balance(g,u))}**｜體力：**${stamina(g,u)}/${staminaMax(g,u)}**`)
    .addFields(
      {name:'🚦 陸運調度',value:`進行中 **${snapshot.active}**｜待收 **${snapshot.ready}**`,inline:true},
      {name:'🧭 行動建議',value:snapshot.directive.slice(0,100),inline:false}
    )
    .setFooter({text:'使用 /資產商城 購買事業載具；選擇事業後可獨立註冊、配置路線、開始營運與領取收入'});
}
function transportGroundOverviewComponents(u) {
  return [
    new ActionRowBuilder().addComponents(
      ...Object.entries(transportBusinessTypes).map(([businessType,type])=>new ButtonBuilder()
        .setCustomId(`transport_business:${u}:${businessType}`).setLabel(type.stationLabel).setEmoji(type.emoji).setStyle(ButtonStyle.Primary))
    ),
    new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`transport_hub_home:${u}`).setLabel('交通事業首頁').setEmoji('🧭').setStyle(ButtonStyle.Secondary))
  ];
}
function transportBusinessDashboardEmbed(g,u,businessType,notice='') {
  requireTransportBusinessType(businessType);
  if(businessType==='rail') ensureStarterTrain(g,u);
  const type=transportBusinessTypes[businessType],stations=ownedTransportBusinessStations(g,u,businessType);
  const company=businessTransportCompany(g,u,businessType),operation=businessTransportOperation(g,u,businessType);
  if(!stations.length) {
    const stationId=transportStationIdByType[businessType],station=assetCatalog[stationId];
    const shopCategory=businessType==='shipping'?'碼頭':'房地產';
    return new EmbedBuilder().setColor(0x607D8B).setTitle(`${type.emoji} ${type.name}經營中心`)
      .setDescription(`${notice?`${notice}\n\n`:''}你目前沒有${type.stationLabel}，請先到 \`/資產商城\` 購買：\n\n${station.name}｜**${fmt(station.price)}**｜營收 ×${station.transportMultiplier}\n\n購買後需另外支付 **${fmt(TRANSPORT_REGISTRATION_FEE)}**，註冊專屬的${type.name}公司行號。`);
  }
  if(!company) {
    return new EmbedBuilder().setColor(type.color).setTitle(`${type.emoji} ${type.name}經營中心`)
      .setDescription(`${notice?`${notice}\n\n`:''}你已擁有${type.stationLabel}，下一步是為 **${type.name}** 單獨註冊公司行號。\n\n註冊手續費：**${fmt(TRANSPORT_REGISTRATION_FEE)}**\n各交通場站、碼頭的公司、路線及行程完全分開，可同時營運。\n\n目前金庫：**${fmt(balance(g,u))}**`);
  }
  const station=assetCatalog[company.station_id],route=transportRoutes[company.route_id];
  const companyLevel=enterpriseLevel(company),companyMultiplier=enterpriseRevenueMultiplier(company);
  const dailyRuns=transportDailyOperationCount(g,u,businessType),nextDailyMultiplier=transportDailyRevenueMultiplier(dailyRuns);
  const upkeepText=transportUpkeepText(g,u,businessType,company);
  const operationEvent=transportEventById(operation?.event_id);
  const operationText=operation
    ? Date.now()>=operation.completes_at
      ? `🟡 **收益已抵達｜等待結算**\n${transportSelectionName(operation.route_id)}｜可領營收 **${fmt(operation.gross_revenue)}**${operationEvent?`\n${operationEvent.emoji} ${operationEvent.name}`:''}`
      : `🟢 **${type.operationLabel}正在執行**\n${transportSelectionName(operation.route_id)}｜<t:${Math.floor(operation.completes_at/1000)}:R> 完成\n預計營收：**${fmt(operation.gross_revenue)}**${operationEvent?`\n${operationEvent.emoji} ${operationEvent.name}`:''}`
    : `⚪ **車隊待命**｜配置完成後即可派遣下一趟${type.operationLabel}。`;
  const fallbackFreightTruck=businessType==='freight'?bestOwnedFreightTruck(g,u):null;
  const selectedVehicle=selectedTransportBusinessVehicle(g,u,businessType,company);
  const trainMultiplier=businessType==='rail'&&selectedVehicle?.asset?1+(selectedVehicle.asset.trainRevenueBonus||0):1;
  const truckMultiplier=businessType==='freight'&&selectedVehicle?.asset?1+(selectedVehicle.asset.truckRevenueBonus||0):1;
  const coachMultiplier=businessType==='coach'&&selectedVehicle?.asset?1+(selectedVehicle.asset.coachRevenueBonus||0):1;
  const shipMultiplier=businessType==='shipping'&&selectedVehicle?.asset?1+(selectedVehicle.asset.shipRevenueBonus||0):1;
  const selectedVehicleText=selectedVehicle
    ? `${transportBusinessVehicleName(selectedVehicle)}${selectedVehicle.asset?.systemGranted?'｜系統配給，不占車庫':selectedVehicle.bonus?`｜營收 **+${Math.round(selectedVehicle.bonus*100)}%**`:'｜無額外加成'}`
    : '尚未配置事業載具';
  const routeEstimate=station&&route&&station.transportType===route.type
    ? `\n\n**🎯 下一趟任務預演**\n基本營收：約 **${fmt(Math.floor(route.baseRevenue*station.transportMultiplier*trainMultiplier*truckMultiplier*coachMultiplier*shipMultiplier*companyMultiplier*nextDailyMultiplier))}**（已套用今日第 ${dailyRuns+1} 趟 ×${nextDailyMultiplier.toFixed(2)}，另有市場需求浮動）\n事業載具：${selectedVehicleText}\n營運成本：**${fmt(route.operatingCost)}**｜體力：**${route.stamina}**｜時間：**${airlineDurationLabel(route.durationMs)}**`
    : '';
  const garage=businessType==='rail'?ensureTrainGarage(g,u):null;
  const garageText=garage?`\n列車車庫：**${ownedGarageTrainCount(g,u)}/${garage.capacity} 格**（配給列車不計）`:'';
  const berth=businessType==='shipping'?shippingBerthStatus(g,u):null;
  const berthText=berth?`\n碼頭船位：**${berth.vessels}/${berth.capacity} 艘**（可用 ${berth.available} 位）｜使用 \`/資產商城\` 購買碼頭或船位擴建。`:'';
  const nextUpgrade=nextEnterpriseUpgrade(company),upgradeText=nextUpgrade?`下一級：**${fmt(nextUpgrade.cost)}**`:'已升至最高等級';
  return new EmbedBuilder()
    .setColor(operation&&Date.now()>=operation.completes_at?0x35C46A:type.color)
    .setTitle(`${type.emoji} ${company.company_name}`)
    .setAuthor({name:`${type.name.toUpperCase()} // LIVE DISPATCH`})
    .setDescription(`${notice?`${notice}\n\n`:''}**企業等級**\nLv.**${companyLevel}**｜營收加成 **+${Math.round((companyMultiplier-1)*100)}%**｜${upgradeText}\n\n**維修・保險・牌照**\n${upkeepText}\n今日已營運：**${dailyRuns} 趟**｜下一趟收益：**×${nextDailyMultiplier.toFixed(2)}**\n\n**${type.name}營運配置**\n公司行號：**${company.company_name}**\n營運場站：${transportSelectionName(company.station_id)}\n營運路線：${transportSelectionName(company.route_id)}\n\n**營運狀態**\n${operationText}${routeEstimate}${garageText}${berthText}\n\n金庫：**${fmt(balance(g,u))}**｜體力：**${stamina(g,u)}/${staminaMax(g,u)}**`);
}
function transportBusinessDashboardPayload(g,u,businessType,notice='') {
  return routeDashboardMediaPayload(transportBusinessDashboardEmbed(g,u,businessType,notice),businessTransportCompany(g,u,businessType)?.route_id,transportRoutes,`${businessType}_map`);
}
function transportBusinessDashboardComponents(g,u,businessType) {
  requireTransportBusinessType(businessType);
  if(businessType==='rail') ensureStarterTrain(g,u);
  const type=transportBusinessTypes[businessType],stations=ownedTransportBusinessStations(g,u,businessType);
  const backButton=()=>new ButtonBuilder().setCustomId(`transport_hub_ground:${u}`).setLabel('陸路・船運總覽').setEmoji('⚓').setStyle(ButtonStyle.Secondary);
  if(!stations.length) return [new ActionRowBuilder().addComponents(backButton())];
  const company=businessTransportCompany(g,u,businessType);
  if(!company) return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`transport_register:${u}:${businessType}`).setLabel(`註冊${type.name}公司｜${fmt(TRANSPORT_REGISTRATION_FEE)}`).setEmoji('🏢').setStyle(ButtonStyle.Success),
    backButton()
  )];
  const rows=[],operation=businessTransportOperation(g,u,businessType),station=assetCatalog[company.station_id];
  rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`transport_station:${u}:${businessType}`).setPlaceholder(`選擇${type.stationLabel}`).setDisabled(!!operation)
    .addOptions(stations.map(id=>({label:assetCatalog[id].name.slice(0,100),value:id,description:`${type.name}｜營收 ×${assetCatalog[id].transportMultiplier}`,default:company.station_id===id})))));
  const vehicleOptions=transportBusinessVehicleOptions(g,u,businessType),selectedVehicle=selectedTransportBusinessVehicle(g,u,businessType,company);
  rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`transport_vehicle:${u}:${businessType}`).setPlaceholder('選擇事業載具').setDisabled(!!operation)
    .addOptions(vehicleOptions.slice(0,25).map(vehicle=>({
      label:transportBusinessVehicleName(vehicle).slice(0,100),
      value:vehicle.id,
      description:(vehicle.asset?.description||vehicle.description||`${type.name}事業載具`).slice(0,100),
      default:selectedVehicle?.id===vehicle.id
    })))));
  const routeEntries=Object.entries(transportRoutes).filter(([,route])=>route.type===businessType);
  rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`transport_route:${u}:${businessType}`).setPlaceholder(`選擇${type.name}路線`).setDisabled(!!operation)
    .addOptions(routeEntries.map(([id,route])=>({label:route.name.slice(0,100),value:id,description:`${airlineDurationLabel(route.durationMs)}｜成本 ${fmt(route.operatingCost)}｜體力 ${route.stamina}`,default:company.route_id===id})))));
  const ready=operation&&Date.now()>=operation.completes_at;
  const nextUpgrade=nextEnterpriseUpgrade(company);
  const hasTrain=businessType!=='rail'||ownedTrainRows(g,u).length>0;
  const validConfiguration=station&&stations.includes(company.station_id)&&transportRoutes[company.route_id]?.type===businessType&&hasTrain&&Boolean(selectedVehicle);
  const actionButtons=[operation
    ? new ButtonBuilder().setCustomId(ready?`transport_claim:${u}:${businessType}`:`transport_refresh:${u}:${businessType}`).setLabel(ready?`領取${type.name}營收`:'重新整理營運狀態').setEmoji(ready?'💰':'🔄').setStyle(ready?ButtonStyle.Success:ButtonStyle.Secondary)
    : new ButtonBuilder().setCustomId(`transport_start:${u}:${businessType}`).setLabel(businessType==='rail'&&!hasTrain?'需要列車才能發車':'確認配置並開始營運').setEmoji('🚦').setStyle(ButtonStyle.Primary).setDisabled(!validConfiguration)];
  if(businessType==='rail') actionButtons.push(new ButtonBuilder().setCustomId(`transport_hub_train_box:${u}`).setLabel('列車車庫・盲盒').setEmoji('🚆').setStyle(ButtonStyle.Success));
  if(businessType==='coach') actionButtons.push(new ButtonBuilder().setCustomId(`transport_hub_coach_box:${u}`).setLabel('客運盲盒').setEmoji('🎫').setStyle(ButtonStyle.Success));
  if(businessType==='shipping') actionButtons.push(new ButtonBuilder().setCustomId(`transport_hub_shipping_box:${u}`).setLabel('船運盲盒').setEmoji('🎫').setStyle(ButtonStyle.Success));
  actionButtons.push(new ButtonBuilder().setCustomId(`enterprise_upgrade:${u}:${businessType}`).setLabel(nextUpgrade?`企業 Lv.${nextUpgrade.level}｜${fmt(nextUpgrade.cost)}`:'企業已滿級').setEmoji('🏢').setStyle(ButtonStyle.Success).setDisabled(!nextUpgrade));
  actionButtons.push(backButton());
  rows.push(new ActionRowBuilder().addComponents(actionButtons));
  return rows;
}
function updateTransportBusinessSelection(g,u,businessType,column,value) {
  requireTransportBusinessType(businessType);
  const company=businessTransportCompany(g,u,businessType);
  if(!company) throw new Error(`請先註冊${transportBusinessTypes[businessType].name}公司行號`);
  if(businessTransportOperation(g,u,businessType)) throw new Error('此事業正在營運，完成並領取營收後才能變更配置');
  if(column==='station_id') {
    if(assetCatalog[value]?.transportType!==businessType||assetQuantity(g,u,value)<1) throw new Error(`你沒有可用的${transportBusinessTypes[businessType].stationLabel}`);
    const currentRoute=transportRoutes[company.route_id];
    db.prepare('UPDATE transport_business_companies SET station_id=?,route_id=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND business_type=?')
      .run(value,currentRoute?.type===businessType?company.route_id:null,g,u,businessType);
    return;
  }
  if(column==='vehicle_id') {
    const vehicle=transportBusinessVehicleOptions(g,u,businessType).find(option=>option.id===value);
    if(!vehicle) throw new Error('你沒有可用的事業載具');
    db.prepare('UPDATE transport_business_companies SET vehicle_id=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND business_type=?')
      .run(value,g,u,businessType);
    return;
  }
  if(column==='route_id') {
    const route=transportRoutes[value],station=assetCatalog[company.station_id];
    if(!station||station.transportType!==businessType||assetQuantity(g,u,company.station_id)<1) throw new Error(`請先選擇自己持有的${transportBusinessTypes[businessType].stationLabel}`);
    if(!route||route.type!==businessType) throw new Error('這條路線與目前事業類型不符');
    db.prepare('UPDATE transport_business_companies SET route_id=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND business_type=?').run(value,g,u,businessType);
    return;
  }
  throw new Error('無效的交通事業營運選項');
}
function startTransportBusinessOperation(g,u,businessType,{skipRandomEvent=false,resolvedEvent=null}={}) {
  requireTransportBusinessType(businessType);
  if(businessType==='rail') ensureStarterTrain(g,u);
  const company=businessTransportCompany(g,u,businessType);
  if(!company) throw new Error(`請先註冊${transportBusinessTypes[businessType].name}公司行號`);
  if(businessTransportOperation(g,u,businessType)) throw new Error(`目前已有${transportBusinessTypes[businessType].operationLabel}進行中`);
  const station=assetCatalog[company.station_id],route=transportRoutes[company.route_id];
  if(!station||station.transportType!==businessType||assetQuantity(g,u,company.station_id)<1) throw new Error(`請先選擇自己持有的${transportBusinessTypes[businessType].stationLabel}`);
  if(!route) throw new Error('請先選擇營運路線');
  if(route.type!==businessType) throw new Error('這條路線與目前事業類型不符');
  const selectedVehicle=selectedTransportBusinessVehicle(g,u,businessType,company);
  const train=businessType==='rail'&&selectedVehicle?.asset?{asset_id:selectedVehicle.id}:null,trainAsset=train&&assetCatalog[train.asset_id];
  const truck=businessType==='freight'&&selectedVehicle?.asset?{asset_id:selectedVehicle.id}:null,truckAsset=truck&&assetCatalog[truck.asset_id];
  const coach=businessType==='coach'&&selectedVehicle?.asset?{asset_id:selectedVehicle.id}:null,coachAsset=coach&&assetCatalog[coach.asset_id];
  const ship=businessType==='shipping'&&selectedVehicle?.asset?{asset_id:selectedVehicle.id}:null,shipAsset=ship&&assetCatalog[ship.asset_id];
  if(!selectedVehicle&&businessType!=='freight') throw new Error('請先選擇事業載具');
  if(businessType==='freight'&&!selectedVehicle&&!fallbackFreightTruck) throw new Error('請先選擇事業載具');
  if(businessType==='rail'&&!trainAsset) throw new Error('火車站必須至少持有一輛列車才能發車');
  if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前無法管理交通事業');
  const staminaUsed=staminaCost(g,u,route.stamina),currentStamina=stamina(g,u);
  if(currentStamina<staminaUsed) throw new Error(`體力不足，需要 ${staminaUsed} 點`);
  const eventDecision=skipRandomEvent
    ? {event:resolvedEvent,requiresStrikeResolution:false,incident:null}
    : prepareTransportRandomEvent(g,u,businessType,route);
  if(eventDecision.requiresStrikeResolution) return {requiresStrikeResolution:true,event:eventDecision.event,incident:eventDecision.incident};
  const event=eventDecision.event;
  const dailyRuns=transportDailyOperationCount(g,u,businessType),dailyMultiplier=transportDailyRevenueMultiplier(dailyRuns);
  const operatingCost=Math.floor(route.operatingCost*(event?.operatingCostMultiplier||1));
  const upkeepQuote=transportUpkeepQuote(g,u,businessType,company),requiredFunds=operatingCost+upkeepQuote.totalDue;
  if(balance(g,u)<requiredFunds) throw new Error(`營運資金不足，需要 ${fmt(requiredFunds)}（含本次到期維持費 ${fmt(upkeepQuote.totalDue)}）`);
  const trainMultiplier=trainAsset?1+trainAsset.trainRevenueBonus:1;
  const truckMultiplier=truckAsset?1+truckAsset.truckRevenueBonus:1;
  const coachMultiplier=coachAsset?1+coachAsset.coachRevenueBonus:1;
  const shipMultiplier=shipAsset?1+shipAsset.shipRevenueBonus:1;
  const demandMultiplier=0.90+Math.random()*0.21;
  const baseGrossRevenue=Math.floor(route.baseRevenue*station.transportMultiplier*trainMultiplier*truckMultiplier*coachMultiplier*shipMultiplier*enterpriseRevenueMultiplier(company)*dailyMultiplier*demandMultiplier*(1+petBonus(g,u,'transport')));
  const grossRevenue=Math.floor(baseGrossRevenue*(event?.revenueMultiplier||1));
  const startedAt=Date.now(),completesAt=startedAt+Math.floor(route.durationMs*(event?.durationMultiplier||1));
  let upkeep;
  db.exec('BEGIN IMMEDIATE');
  try {
    upkeep=settleTransportUpkeepUnlocked(g,u,businessType,company);
    changeBalanceUnlocked(g,u,-operatingCost,'transport_operation',u,`${company.company_name}｜${route.name} 營運成本`);
    db.prepare('UPDATE player_stats SET stamina=stamina-? WHERE guild_id=? AND user_id=?').run(staminaUsed,g,u);
    db.prepare('INSERT INTO transport_business_operations(guild_id,user_id,business_type,station_id,route_id,vehicle_id,train_id,truck_id,gross_revenue,operating_cost,event_id,started_at,completes_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(g,u,businessType,company.station_id,company.route_id,selectedVehicle.id,train?.asset_id||null,truck?.asset_id||null,grossRevenue,operatingCost,event?.id||null,startedAt,completesAt);
    recordTransportDailyOperationUnlocked(g,u,businessType);
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return {company,station,route,type:transportBusinessTypes[businessType],event,operatingCost,vehicle:selectedVehicle,train:trainAsset,truck:truckAsset,coach:coachAsset,ship:shipAsset,trainMultiplier,truckMultiplier,coachMultiplier,shipMultiplier,grossRevenue,staminaUsed,startedAt,completesAt,dailyRunNumber:dailyRuns+1,dailyMultiplier,upkeep};
}
function claimTransportBusinessRevenue(g,u,businessType) {
  const company=businessTransportCompany(g,u,businessType),operation=businessTransportOperation(g,u,businessType);
  if(!operation) throw new Error('目前沒有可結算的交通營運任務');
  if(Date.now()<operation.completes_at) throw new Error('交通營運任務尚未完成，請稍後再領取營收');
  db.exec('BEGIN IMMEDIATE');
  try {
    const next=changeBalanceUnlocked(g,u,operation.gross_revenue,'transport_revenue',u,`${company?.company_name||'交通公司行號'}｜${transportSelectionName(operation.route_id)} 營運收入`);
    db.prepare('DELETE FROM transport_business_operations WHERE guild_id=? AND user_id=? AND business_type=?').run(g,u,businessType);
    db.exec('COMMIT');
    return {operation,next,profit:operation.gross_revenue-operation.operating_cost};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
let transportCompletionNotificationRunning=false;
async function notifyCompletedTransportOperations() {
  if(transportCompletionNotificationRunning) return;
  transportCompletionNotificationRunning=true;
  try {
    const completedOperations=db.prepare(`
      SELECT operation.*,company.company_name
      FROM transport_business_operations operation
      LEFT JOIN transport_business_companies company
        ON company.guild_id=operation.guild_id AND company.user_id=operation.user_id AND company.business_type=operation.business_type
      WHERE operation.completes_at<=?
        AND (operation.dm_notified_at IS NULL OR operation.channel_notified_at IS NULL)
      ORDER BY operation.completes_at
    `).all(Date.now());
    for(const operation of completedOperations) {
      const companyName=operation.company_name||'交通公司行號';
      const route=transportRoutes[operation.route_id],type=transportBusinessTypes[route?.type];
      const routeName=transportSelectionName(operation.route_id);
      const stationName=transportSelectionName(operation.station_id);
      const executionAsset=operation.business_type==='freight'
        ? assetCatalog[operation.truck_id]||assetCatalog[operation.vehicle_id]
        : operation.business_type==='rail'
          ? assetCatalog[operation.train_id]||assetCatalog[operation.vehicle_id]
          : assetCatalog[operation.vehicle_id];
      const executionLabel=operation.business_type==='freight'?'🚛 執行卡車':operation.business_type==='rail'?'🚆 執行列車':operation.business_type==='shipping'?'⚓ 執行船舶':'🚌 執行客運車輛';
      const executionName=executionAsset?.name||(operation.business_type==='freight'?'🚛 基礎貨運車隊':operation.business_type==='coach'?'🚌 基礎客運車隊':operation.business_type==='shipping'?'⚓ 基礎船運船隊':'基礎列車（未配置專屬車輛）');
      const profit=operation.gross_revenue-operation.operating_cost;
      const completedTimestamp=Math.floor(operation.completes_at/1000);
      if(operation.dm_notified_at===null) {
        try {
          const user=await client.users.fetch(operation.user_id);
          await user.send({
            embeds:[new EmbedBuilder()
              .setColor(0x35C46A)
              .setTitle(`${type?.emoji||'🚉'} 交通事業行程已完成`)
              .setDescription(`你的${type?.operationLabel||'交通營運任務'}已順利完成！\n\n請回到伺服器開啟 \`/交通事業\` 面板，領取本次營收。`)
              .addFields(
                {name:'🏢 公司行號',value:companyName,inline:false},
                {name:'🧭 事業類別',value:type?.name||'交通事業',inline:true},
                {name:'🗺️ 完成路線',value:routeName,inline:true},
                {name:'🚉 營運場站',value:stationName,inline:false},
                {name:executionLabel,value:executionName,inline:false},
                {name:'💰 可領營收',value:fmt(operation.gross_revenue),inline:true},
                {name:'📈 本次淨收益',value:fmt(profit),inline:true},
                {name:'🕒 完成時間',value:`<t:${completedTimestamp}:F>`,inline:false}
              )
              .setFooter({text:'營收需由玩家在交通事業面板中手動領取'})
              .setTimestamp(new Date(operation.completes_at))],
            allowedMentions:{parse:[]}
          });
          db.prepare('UPDATE transport_business_operations SET dm_notified_at=? WHERE guild_id=? AND user_id=? AND business_type=? AND started_at=?')
            .run(Date.now(),operation.guild_id,operation.user_id,operation.business_type,operation.started_at);
        } catch(error) {
          const errorCode=Number(error?.code||error?.rawError?.code||0);
          if(errorCode===50007) {
            db.prepare('UPDATE transport_business_operations SET dm_notified_at=-1 WHERE guild_id=? AND user_id=? AND business_type=? AND started_at=?')
              .run(operation.guild_id,operation.user_id,operation.business_type,operation.started_at);
            console.warn(`交通事業完成私訊無法送達（玩家關閉私訊） guild=${operation.guild_id} user=${operation.user_id}`);
          } else {
            console.error(`交通事業完成私訊失敗 guild=${operation.guild_id} user=${operation.user_id}: ${error.message}`);
          }
        }
      }
      if(operation.channel_notified_at===null) {
        try {
          const channel=await client.channels.fetch(TRANSPORT_COMPLETION_CHANNEL_ID);
          if(!channel?.isTextBased()||typeof channel.send!=='function') throw new Error('指定的交通事業完成頻道不是可發送訊息的文字頻道');
          const message=await channel.send({
            embeds:[new EmbedBuilder()
              .setColor(type?.color||0x455A64)
              .setTitle('📡 交通事業完成推播')
              .setDescription(`玩家 <@${operation.user_id}> 的${type?.operationLabel||'交通營運任務'}已完成。`)
              .addFields(
                {name:'🏢 公司行號',value:companyName,inline:false},
                {name:'🧭 事業類別',value:type?.name||'交通事業',inline:true},
                {name:'👤 事業擁有者',value:`<@${operation.user_id}>`,inline:true},
                {name:'🚉 營運場站',value:stationName,inline:false},
                {name:'🗺️ 完成路線',value:routeName,inline:false},
                {name:executionLabel,value:executionName,inline:false},
                {name:'💰 可領營收',value:fmt(operation.gross_revenue),inline:true},
                {name:'📈 本次淨收益',value:fmt(profit),inline:true},
                {name:'🕒 完成時間',value:`<t:${completedTimestamp}:F>`,inline:false}
              )
              .setTimestamp(new Date(operation.completes_at))],
            allowedMentions:{parse:[]}
          });
          if(channel.type===ChannelType.GuildAnnouncement) {
            try { await message.crosspost(); }
            catch(error) { console.error(`交通事業完成公告發布失敗 channel=${TRANSPORT_COMPLETION_CHANNEL_ID}: ${error.message}`); }
          }
          db.prepare('UPDATE transport_business_operations SET channel_notified_at=? WHERE guild_id=? AND user_id=? AND business_type=? AND started_at=?')
            .run(Date.now(),operation.guild_id,operation.user_id,operation.business_type,operation.started_at);
        } catch(error) {
          console.error(`交通事業完成頻道推播失敗 channel=${TRANSPORT_COMPLETION_CHANNEL_ID} guild=${operation.guild_id} user=${operation.user_id}: ${error.message}`);
        }
      }
    }
  } catch(error) {
    console.error(`檢查交通事業完成通知失敗：${error.message}`);
  } finally {
    transportCompletionNotificationRunning=false;
  }
}
const HIDEOUT_MAX_LEVEL=5;
const PROPERTY_BUSINESS_MAX_LEVEL=10;
const PROPERTY_REGISTRATION_FEE=500000;
const propertyRevenueEvents=[
  {id:'quiet',name:'淡季空置',emoji:'🌧️',multiplier:0.72,text:'本期租客到訪偏低，入住率不如預期。'},
  {id:'steady',name:'穩定出租',emoji:'🏠',multiplier:1,text:'租客與商戶如期續約，營收維持穩定。'},
  {id:'premium',name:'高端長約',emoji:'📈',multiplier:1.22,text:'高端住客／企業客戶簽下長約。'},
  {id:'event',name:'城市盛事',emoji:'🎆',multiplier:1.55,text:'城市活動帶來大量訂房與商務需求。'}
];
function propertyBusinessWeek() {
  const date=new Date(`${taipeiDay()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
  return date.toISOString().slice(0,10);
}
function ownedPropertyBusinessAssets(g,u) {
  return assetsOf(g,u)
    .filter(row=>assetCatalog[row.asset_id]?.propertyBusiness&&row.quantity>0)
    .sort((a,b)=>(assetCatalog[b.asset_id].price||0)-(assetCatalog[a.asset_id].price||0));
}
function propertyBusinessRecord(g,u,propertyId) {
  return db.prepare('SELECT * FROM property_businesses WHERE guild_id=? AND user_id=? AND property_id=?').get(g,u,propertyId)||null;
}
function propertyOperation(g,u,propertyId) {
  return db.prepare('SELECT * FROM property_operations WHERE guild_id=? AND user_id=? AND property_id=?').get(g,u,propertyId)||null;
}
function propertyUpgradeCost(asset,business) {
  const level=Number(business?.level||1);
  if(level>=PROPERTY_BUSINESS_MAX_LEVEL) return null;
  return Math.round(asset.price*(0.025+level*0.0125));
}
function propertyUpkeep(g,u,asset,business) {
  const today=taipeiDay(),week=propertyBusinessWeek(),definition=asset.propertyBusiness;
  const charges=[];
  if(business.maintenance_day!==today) charges.push({kind:'property_maintenance',label:'日常維護',amount:Math.round(asset.price*definition.maintenanceRate)});
  if(business.insurance_day!==today) charges.push({kind:'property_maintenance',label:'營運保險',amount:Math.round(asset.price*definition.insuranceRate)});
  if(business.license_week!==week) charges.push({kind:'property_license',label:'營業牌照續期',amount:Math.round(asset.price*definition.licenseRate)});
  return {today,week,charges,total:charges.reduce((sum,charge)=>sum+charge.amount,0)};
}
function registerPropertyBusiness(g,u,propertyId) {
  const asset=assetCatalog[propertyId];
  if(!asset?.propertyBusiness||assetQuantity(g,u,propertyId)<1) throw new Error('你沒有可營運的房地產，請先到資產商城購買。');
  if(propertyBusinessRecord(g,u,propertyId)) throw new Error('這棟房地產已完成公司登記。');
  db.exec('BEGIN IMMEDIATE');
  try {
    changeBalanceUnlocked(g,u,-PROPERTY_REGISTRATION_FEE,'property_registration',u,`房地產公司登記｜${asset.name}`);
    db.prepare('INSERT INTO property_businesses(guild_id,user_id,property_id) VALUES(?,?,?)').run(g,u,propertyId);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return propertyBusinessRecord(g,u,propertyId);
}
function startPropertyOperation(g,u,propertyId) {
  const asset=assetCatalog[propertyId],definition=asset?.propertyBusiness,business=propertyBusinessRecord(g,u,propertyId);
  if(!definition||assetQuantity(g,u,propertyId)<1) throw new Error('這棟房地產已不在你的資產中。');
  if(!business) throw new Error('請先完成房地產公司登記。');
  if(propertyOperation(g,u,propertyId)) throw new Error('這棟房地產已有一筆營運中的招商案件。');
  if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前無法管理房地產事業。');
  const upkeep=propertyUpkeep(g,u,asset,business),baseCost=definition.operatingCost,totalCost=baseCost+upkeep.total;
  if(balance(g,u)<totalCost) throw new Error(`營運資金不足，需要 ${fmt(totalCost)}`);
  const event=propertyRevenueEvents[Math.floor(Math.random()*propertyRevenueEvents.length)];
  const condition=business.maintenance_day!==upkeep.today?100:Number(business.condition||100);
  const conditionMultiplier=0.75+Math.max(40,Math.min(100,condition))/400;
  const levelMultiplier=1+(Math.max(1,Number(business.level||1))-1)*0.08;
  const grossRevenue=Math.floor(definition.baseRevenue*levelMultiplier*conditionMultiplier*event.multiplier*(1+petBonus(g,u,'property')));
  const startedAt=Date.now(),completesAt=startedAt+definition.durationMs,conditionAfter=Math.max(40,condition-(6+Math.floor(Math.random()*7)));
  db.exec('BEGIN IMMEDIATE');
  try {
    for(const charge of upkeep.charges) changeBalanceUnlocked(g,u,-charge.amount,charge.kind,u,`${asset.name}｜${charge.label}`);
    changeBalanceUnlocked(g,u,-baseCost,'property_operation',u,`${asset.name}｜${definition.label}招商成本`);
    db.prepare(`UPDATE property_businesses
      SET condition=?,maintenance_day=?,insurance_day=?,license_week=?,updated_at=CURRENT_TIMESTAMP
      WHERE guild_id=? AND user_id=? AND property_id=?`)
      .run(conditionAfter,upkeep.today,upkeep.today,upkeep.week,g,u,propertyId);
    db.prepare(`INSERT INTO property_operations(guild_id,user_id,property_id,gross_revenue,operating_cost,event_id,started_at,completes_at)
      VALUES(?,?,?,?,?,?,?,?)`).run(g,u,propertyId,grossRevenue,totalCost,event.id,startedAt,completesAt);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return {asset,business:{...business,condition:conditionAfter},event,upkeep,baseCost,totalCost,grossRevenue,startedAt,completesAt};
}
function claimPropertyRevenue(g,u,propertyId) {
  const asset=assetCatalog[propertyId],operation=propertyOperation(g,u,propertyId);
  if(!operation) throw new Error('目前沒有可領取的房地產營收。');
  if(Date.now()<operation.completes_at) throw new Error('招商案件尚未完成，請稍後再領取營收。');
  db.exec('BEGIN IMMEDIATE');
  try {
    const next=changeBalanceUnlocked(g,u,operation.gross_revenue,'property_revenue',u,`${asset?.name||propertyId}｜租金與營運收入`);
    db.prepare('DELETE FROM property_operations WHERE guild_id=? AND user_id=? AND property_id=?').run(g,u,propertyId);
    db.prepare('UPDATE property_businesses SET total_collected=total_collected+?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND property_id=?')
      .run(operation.gross_revenue,g,u,propertyId);
    db.exec('COMMIT');
    return {operation,next,profit:operation.gross_revenue-operation.operating_cost};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function upgradePropertyBusiness(g,u,propertyId) {
  const asset=assetCatalog[propertyId],business=propertyBusinessRecord(g,u,propertyId);
  if(!asset?.propertyBusiness||assetQuantity(g,u,propertyId)<1||!business) throw new Error('請先持有並登記這棟房地產。');
  const cost=propertyUpgradeCost(asset,business);
  if(cost===null) throw new Error('這棟房地產已達最高等級。');
  db.exec('BEGIN IMMEDIATE');
  try {
    changeBalanceUnlocked(g,u,-cost,'property_upgrade',u,`${asset.name}｜營運升級 Lv.${Number(business.level)+1}`);
    db.prepare('UPDATE property_businesses SET level=level+1,condition=MIN(100,condition+15),updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND property_id=?').run(g,u,propertyId);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return {cost,business:propertyBusinessRecord(g,u,propertyId)};
}
function propertyBusinessEmbed(g,u,propertyId=null,notice='') {
  const owned=ownedPropertyBusinessAssets(g,u);
  if(!owned.length) return new EmbedBuilder().setColor(0x455A64).setTitle('🏙️ 房地產事業').setDescription(`${notice?`${notice}\n\n`:''}你尚未持有可營運的建築。請到 \`/資產商城\` 購買服務式公寓、商辦中心或大飯店。\n\n房地產不是單純躺賺：每天首次招商會支付維護與保險、每週續期牌照，並可投入資金升級以提高租金。`);
  const selected=owned.find(row=>row.asset_id===propertyId)||owned[0],asset=assetCatalog[selected.asset_id],definition=asset.propertyBusiness,business=propertyBusinessRecord(g,u,selected.asset_id),operation=propertyOperation(g,u,selected.asset_id);
  const status=!business
    ? `尚未登記公司｜一次性登記費 **${fmt(PROPERTY_REGISTRATION_FEE)}**`
    : operation
      ? Date.now()>=operation.completes_at
        ? `✅ **本期${definition.label}已完成**｜可領 **${fmt(operation.gross_revenue)}**`
        : `🏗️ **${definition.label}招商中**｜<t:${Math.floor(operation.completes_at/1000)}:R> 完成\n預計營收：**${fmt(operation.gross_revenue)}**`
      : `🟢 可開始下一期${definition.label}`;
  const upkeep=business?propertyUpkeep(g,u,asset,business):null;
  const upkeepText=upkeep?.charges.length?upkeep.charges.map(charge=>`${charge.label} ${fmt(charge.amount)}`).join('｜'):'今日維護、保險與本週牌照均已結算';
  const level=Number(business?.level||1),condition=Number(business?.condition||100),nextCost=business?propertyUpgradeCost(asset,business):null;
  return new EmbedBuilder().setColor(asset.rarity==='限定'?0xFF2D95:asset.rarity==='神話'?0x9C27B0:0xD4AF37).setTitle(`🏙️ ${asset.name}`)
    .setDescription(`${notice?`${notice}\n\n`:''}${asset.description}\n\n**營運狀態**\n${status}\n\n**建築資料**\n類型：**${definition.label}**｜營運時間：**${airlineDurationLabel(definition.durationMs)}**\n等級：**Lv.${level}/${PROPERTY_BUSINESS_MAX_LEVEL}**｜建築狀況：**${condition}/100**\n基礎營收：**${fmt(definition.baseRevenue)}**｜招商成本：**${fmt(definition.operatingCost)}**\n今日／本週待結算：${upkeepText}\n${business?`累積領取：**${fmt(business.total_collected)}**\n下級升級：${nextCost===null?'**已滿級**':`**${fmt(nextCost)}**（租金 +8%、狀況 +15）`}`:'完成登記後即可開始經營。'}\n\n金庫：**${fmt(balance(g,u))}**`)
    .setFooter({text:'租金受建築等級、狀況與市場事件影響；維護、保險、牌照與升級費均會進入賭場中央寶庫。'});
}
function propertyBusinessComponents(g,u,propertyId=null) {
  const owned=ownedPropertyBusinessAssets(g,u);
  if(!owned.length) return [];
  const selected=owned.find(row=>row.asset_id===propertyId)||owned[0],asset=assetCatalog[selected.asset_id],business=propertyBusinessRecord(g,u,selected.asset_id),operation=propertyOperation(g,u,selected.asset_id),ready=operation&&Date.now()>=operation.completes_at;
  const rows=[new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`property_business_select:${u}`).setPlaceholder('選擇要管理的建築').addOptions(owned.slice(0,25).map(row=>({label:assetCatalog[row.asset_id].name.slice(0,100),value:row.asset_id,description:`原價 ${fmt(assetCatalog[row.asset_id].price)}｜${assetCatalog[row.asset_id].propertyBusiness.label}`,default:row.asset_id===selected.asset_id}))))];
  const actions=[];
  if(!business) actions.push(new ButtonBuilder().setCustomId(`property_register:${u}:${selected.asset_id}`).setLabel(`登記公司｜${fmt(PROPERTY_REGISTRATION_FEE)}`).setEmoji('📝').setStyle(ButtonStyle.Success));
  else {
    const operationAction=ready?'property_claim':operation?'property_refresh':'property_start';
    actions.push(new ButtonBuilder().setCustomId(`${operationAction}:${u}:${selected.asset_id}`).setLabel(ready?'領取本期租金':operation?'重新整理':'開始招商').setEmoji(ready?'💰':operation?'🔄':'🏗️').setStyle(ready?ButtonStyle.Success:operation?ButtonStyle.Secondary:ButtonStyle.Primary));
    // 招商開始時已固定本期營收，升級可在期間進行並從下一期開始生效。
    actions.push(new ButtonBuilder().setCustomId(`property_upgrade:${u}:${selected.asset_id}`).setLabel('升級建築').setEmoji('⬆️').setStyle(ButtonStyle.Secondary).setDisabled(propertyUpgradeCost(asset,business)===null));
  }
  // 招商進行中時，主按鈕本身就是重新整理；不可再建立同一個 custom ID，否則 Discord 會拒絕整個訊息。
  if(!operation) actions.push(new ButtonBuilder().setCustomId(`property_refresh:${u}:${selected.asset_id}`).setLabel('重新整理').setEmoji('🔄').setStyle(ButtonStyle.Secondary));
  rows.push(new ActionRowBuilder().addComponents(actions));
  return rows;
}
function propertyBusinessPayload(g,u,propertyId=null,notice='') {
  const owned=ownedPropertyBusinessAssets(g,u),selected=owned.find(row=>row.asset_id===propertyId)||owned[0],asset=selected&&assetCatalog[selected.asset_id],embed=propertyBusinessEmbed(g,u,selected?.asset_id,notice),payload={embeds:[embed],components:propertyBusinessComponents(g,u,selected?.asset_id),attachments:[],files:[]};
  const image=asset&&assetDisplayImage(asset,selected.asset_id),path=image&&assetPath(image);
  if(path&&existsSync(path)) {
    const imageName=`property_${selected.asset_id}${extname(image)||'.png'}`;
    embed.setImage(`attachment://${imageName}`);
    payload.files=[new AttachmentBuilder(path,{name:imageName})];
  }
  return payload;
}
const hideoutUpgradeCatalog={
  vault:{name:'地下金庫',emoji:'🏦',column:'vault_level',costs:[100000,300000,800000,2000000,5000000],effect:'團隊搶劫戰利品每級 +2%'},
  armory:{name:'武器庫',emoji:'🔫',column:'armory_level',costs:[80000,250000,650000,1500000,4000000],effect:'團隊搶劫成功率每級 +0.5%'},
  garage:{name:'秘密車庫',emoji:'🚘',column:'garage_level',costs:[100000,350000,900000,2200000,5500000],effect:'團隊搶劫成功率每級 +0.5%'},
  security:{name:'保全系統',emoji:'🛡️',column:'security_level',costs:[120000,400000,1000000,2500000,6000000],effect:'團隊搶劫成功率每級 +0.5%，失敗刑期每級 -30 秒，成功搶劫後警察攻堅率每級 -5%'}
};
function ownedHideoutProperties(g,u) {
  return assetsOf(g,u)
    .filter(row=>assetCatalog[row.asset_id]?.category==='房地產'&&!assetCatalog[row.asset_id]?.temporaryHours)
    .sort((a,b)=>(assetCatalog[b.asset_id]?.price||0)-(assetCatalog[a.asset_id]?.price||0));
}
function hideoutRecord(g,u,{requireOwned=true}={}) {
  const row=db.prepare('SELECT * FROM player_hideouts WHERE guild_id=? AND user_id=?').get(g,u)||null;
  if(!row||!assetCatalog[row.property_id]) return null;
  if(requireOwned&&assetQuantity(g,u,row.property_id)<1) return null;
  return row;
}
function hideoutPropertyChanceBonus(propertyId) {
  const price=assetCatalog[propertyId]?.price||0;
  if(price>=5000000) return 2;
  if(price>=500000) return 1.5;
  if(price>=200000) return 1;
  if(price>=50000) return 0.5;
  return 0;
}
function hideoutHeistChanceBonus(g,u) {
  const row=hideoutRecord(g,u);
  if(!row) return 0;
  return hideoutPropertyChanceBonus(row.property_id)+(row.armory_level+row.garage_level+row.security_level)*0.5;
}
function hideoutLootMultiplier(g,u) {
  const row=hideoutRecord(g,u);
  return row?1+row.vault_level*0.02:1;
}
function hideoutJailReductionMs(g,u) {
  const row=hideoutRecord(g,u);
  return row?row.security_level*30_000:0;
}
function hideoutUpgradeCost(row,key) {
  const definition=hideoutUpgradeCatalog[key],level=definition&&row?Number(row[definition.column]||0):0;
  return definition&&level<HIDEOUT_MAX_LEVEL?definition.costs[level]:null;
}
function purchaseHideoutUpgrade(g,u,key) {
  const row=hideoutRecord(g,u),definition=hideoutUpgradeCatalog[key];
  if(!row) throw new Error('請先選擇一間目前持有的房地產作為藏身處');
  if(!definition) throw new Error('找不到這項藏身處升級');
  const currentLevel=Number(row[definition.column]||0),cost=hideoutUpgradeCost(row,key);
  if(cost===null) throw new Error(`${definition.name}已達最高等級`);
  db.exec('BEGIN IMMEDIATE');
  try {
    const current=ensureWallet(g,u);
    if(current<cost) throw new Error(`金幣不足，升級 ${definition.name} 需要 ${fmt(cost)}`);
    const next=current-cost;
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,g,u);
    db.prepare(`UPDATE player_hideouts SET ${definition.column}=${definition.column}+1,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?`).run(g,u);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(g,u,-cost,next,'hideout_upgrade',u,`藏身處升級｜${definition.name} Lv.${currentLevel+1}`);
    db.exec('COMMIT');
    return {definition,level:currentLevel+1,cost,balance:next};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function hideoutEmbed(g,u,notice='') {
  const row=hideoutRecord(g,u),stored=hideoutRecord(g,u,{requireOwned:false}),property=row?assetCatalog[row.property_id]:null;
  if(!row) {
    const reason=stored?'原本設定的房地產已不在你的資產中，請重新選擇。':'從現有房地產中選擇一間作為行動基地。';
    return new EmbedBuilder().setColor(0x37474F).setTitle('🏚️ 藏身處系統').setDescription(`${notice?`${notice}\n\n`:''}${reason}\n\n藏身處升級可提升團隊搶劫成功率與戰利品，並縮短失敗後的刑期。升級金幣會直接銷毀。`);
  }
  const upgrades=Object.entries(hideoutUpgradeCatalog).map(([key,definition])=>{
    const level=Number(row[definition.column]||0),next=hideoutUpgradeCost(row,key);
    return `${definition.emoji} **${definition.name} Lv.${level}/${HIDEOUT_MAX_LEVEL}**\n└ ${definition.effect}${next===null?'｜已滿級':`｜下級 ${fmt(next)}`}`;
  }).join('\n\n');
  const chance=hideoutHeistChanceBonus(g,u),loot=Math.round((hideoutLootMultiplier(g,u)-1)*100),jail=hideoutJailReductionMs(g,u)/1000;
  return new EmbedBuilder().setColor(0x6D4C41).setTitle('🏚️ 我的藏身處').setDescription(`${notice?`${notice}\n\n`:''}目前據點：**${property.name}**\n房產基礎加成：**+${hideoutPropertyChanceBonus(row.property_id)}%** 搶劫成功率\n\n${upgrades}\n\n**目前總效果**\n搶劫成功率：**+${chance}%**\n成功戰利品：**+${loot}%**\n失敗刑期減免：**${jail} 秒**\n\n升級費用會直接銷毀，是高階玩家的長期建設項目。`);
}
const hideoutShowcaseCategories={
  weapons:{label:'武器庫收藏',emoji:'🔫',categories:['武器']},
  vehicles:{label:'車輛收藏',emoji:'🚗',categories:['汽車','機車']},
  aircraft:{label:'飛行器收藏',emoji:'🚁',categories:['飛行器']},
  boats:{label:'船隻收藏',emoji:'🛥️',categories:['郵輪']}
};
function hideoutShowcaseAssets(g,u,categoryKey) {
  const definition=hideoutShowcaseCategories[categoryKey];
  if(!definition) return [];
  return assetsOf(g,u)
    .filter(row=>definition.categories.includes(assetCatalog[row.asset_id]?.category))
    .sort((a,b)=>(assetCatalog[b.asset_id]?.price||0)-(assetCatalog[a.asset_id]?.price||0));
}
function hideoutShowcaseEmbed(g,u,categoryKey,assetId=null) {
  const definition=hideoutShowcaseCategories[categoryKey],rows=hideoutShowcaseAssets(g,u,categoryKey);
  if(!definition) return null;
  if(assetId) {
    const row=rows.find(entry=>entry.asset_id===assetId),asset=row&&assetCatalog[assetId];
    if(asset) return new EmbedBuilder().setColor(0x455A64).setTitle(`${definition.emoji} 藏身處資產展示`).setDescription(`**${asset.name} × ${row.quantity}**\n${asset.description}\n\n分類：${asset.category}｜稀有度：${asset.rarity||'一般'}｜原價：${fmt(asset.price)}`);
  }
  const list=rows.length
    ? rows.slice(0,25).map(row=>`${assetCatalog[row.asset_id].name} × **${row.quantity}**｜${fmt(assetCatalog[row.asset_id].price)}`).join('\n')
    : `目前沒有${definition.label}可供展示。`;
  return new EmbedBuilder().setColor(0x455A64).setTitle(`${definition.emoji} ${definition.label}`).setDescription(`${list}\n\n${rows.length>25?'僅顯示價值最高的 25 項資產。':'從下方選單可查看單項圖片與資料。'}`);
}
function hideoutComponents(g,u,{showcaseCategory=null,showcaseAssetId=null}={}) {
  const properties=ownedHideoutProperties(g,u),row=hideoutRecord(g,u);
  const components=[];
  if(properties.length) {
    components.push(new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder().setCustomId(`hideout_property:${u}`).setPlaceholder('選擇要設為藏身處的房地產').addOptions(
        ...properties.slice(0,25).map(({asset_id})=>({label:assetCatalog[asset_id].name.slice(0,100),description:`原價 ${fmt(assetCatalog[asset_id].price)} 金幣`,value:asset_id,default:row?.property_id===asset_id}))
      )
    ));
  }
  if(row) {
    components.push(new ActionRowBuilder().addComponents(
      ...Object.entries(hideoutUpgradeCatalog).map(([key,definition])=>new ButtonBuilder()
        .setCustomId(`hideout_upgrade:${u}:${key}`)
        .setLabel(`${definition.name}${hideoutUpgradeCost(row,key)===null?'（滿級）':''}`)
        .setEmoji(definition.emoji)
        .setStyle(ButtonStyle.Primary)
        .setDisabled(hideoutUpgradeCost(row,key)===null))
    ));
    components.push(new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder().setCustomId(`hideout_showcase_category:${u}`).setPlaceholder('展示藏身處內的資產').addOptions(
        ...Object.entries(hideoutShowcaseCategories).map(([value,definition])=>({
          label:definition.label,emoji:definition.emoji,value,default:value===showcaseCategory,
          description:`目前 ${hideoutShowcaseAssets(g,u,value).reduce((sum,item)=>sum+item.quantity,0)} 件`
        }))
      )
    ));
    const showcaseRows=showcaseCategory?hideoutShowcaseAssets(g,u,showcaseCategory):[];
    if(showcaseRows.length) {
      components.push(new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder().setCustomId(`hideout_showcase_asset:${u}:${showcaseCategory}`).setPlaceholder('選擇要展示的資產').addOptions(
          ...showcaseRows.slice(0,25).map(({asset_id,quantity})=>({
            label:assetCatalog[asset_id].name.slice(0,100),description:`持有 ${quantity}｜原價 ${fmt(assetCatalog[asset_id].price)}`,
            value:asset_id,default:asset_id===showcaseAssetId
          }))
        )
      ));
    }
  }
  return components;
}
const assetShopCategories={
  property:{label:'房地產',emoji:'🏠',catalog:['房地產']},
  dock:{label:'船運碼頭・船位',emoji:'⚓',catalog:['碼頭']},
  car:{label:'汽車',emoji:'🚗',catalog:['汽車','收藏品']},
  aircraft:{label:'飛行器',emoji:'🚁',catalog:['飛行器']},
  train:{label:'列車',emoji:'🚆',catalog:['列車']},
  coach:{label:'客運巴士',emoji:'🚌',catalog:['客運巴士']},
  truck:{label:'卡車',emoji:'🚛',catalog:['卡車']},
  motorcycle:{label:'機車',emoji:'🏍️',catalog:['機車']},
  boat:{label:'船隻',emoji:'🛥️',catalog:['郵輪']},
  armory:{label:'武器與彈藥',emoji:'🔫',catalog:['武器','彈藥']}
};
const assaultRifleAssetIds=new Set([
  'weapon_m4a1','weapon_hk416','weapon_scar_l','weapon_ak47','weapon_ak74m',
  'weapon_ak12','weapon_fn_fal','weapon_g3a3','weapon_qbz95','weapon_aug_a3'
]);
const goldenWeaponAssetIds=new Set([
  'weapon_golden_m4a1','weapon_golden_ak47','weapon_golden_hk416','weapon_golden_scar_l','weapon_golden_famas',
  'weapon_golden_g36c','weapon_golden_qbz95','weapon_golden_ak12','weapon_golden_aug_a3','weapon_golden_k2'
]);
const handgunAssetIds=new Set([
  'weapon_glock17','weapon_sig_p226','weapon_hk_usp','weapon_colt_1911','weapon_fn_five_seven',
  'weapon_desert_eagle_50ae','weapon_beretta_92fs','weapon_cz75','weapon_walther_p99','weapon_m9a3'
]);
const goldenHandgunAssetIds=new Set([
  'weapon_golden_desert_eagle_50ae','weapon_golden_glock17','weapon_golden_sig_p226','weapon_golden_hk_usp','weapon_golden_fn_five_seven',
  'weapon_golden_colt_1911','weapon_golden_beretta_92fs','weapon_golden_cz75','weapon_golden_walther_p99','weapon_golden_p08_luger'
]);
const sniperRifleAssetIds=new Set([
  'weapon_m24_sws','weapon_awp','weapon_barrett_m82a1','weapon_dragunov_svd','weapon_cheytac_m200',
  'weapon_kar98k','weapon_l96a1','weapon_trg_22','weapon_vsk_94','weapon_psg1'
]);
const goldenSniperAssetIds=new Set([
  'weapon_golden_m24_sws','weapon_golden_awp','weapon_golden_barrett_m82a1','weapon_golden_dragunov_svd','weapon_golden_cheytac_m200',
  'weapon_golden_kar98k','weapon_golden_l96a1','weapon_golden_trg_22','weapon_golden_vsk_94','weapon_golden_psg1'
]);
const shotgunAssetIds=new Set(['weapon_shotgun',...shotgunSeries.map(shotgun=>`weapon_shotgun_${shotgun.key}`)]);
const goldenShotgunAssetIds=new Set(shotgunSeries.map(shotgun=>`weapon_golden_shotgun_${shotgun.key}`));
const armoryShopSections={
  assault_rifle:{label:'突擊步槍',emoji:'🔫',description:'M4A1、HK416、AK 系列等自動步槍'},
  handgun:{label:'手槍',emoji:'🔫',description:'Glock 17、P226、Desert Eagle 等半自動手槍'},
  shotgun:{label:'霰彈槍',emoji:'💥',description:'泵動、雙管、槓桿與彈鼓等近距離武器'},
  sniper_rifle:{label:'狙擊槍',emoji:'🎯',description:'M24、AWP、Barrett、CheyTac 等遠距離武器'},
  golden_weapon:{label:'黃金武器',emoji:'🏆',description:'888,888 金幣起的神話黃金限定步槍'},
  golden_handgun:{label:'黃金手槍',emoji:'✨',description:'88,888 金幣起的黃金收藏手槍'},
  golden_shotgun:{label:'黃金霰彈槍',emoji:'🌠',description:'888,888 金幣起的黃金典藏霰彈槍'},
  golden_sniper:{label:'黃金狙擊槍',emoji:'🌟',description:'888,888 金幣起的黃金限定狙擊槍'},
  other_weapon:{label:'其他武器',emoji:'🛡️',description:'制式手槍與衝鋒槍等基礎武器'},
  ammunition:{label:'彈藥',emoji:'📦',description:'各類武器使用的彈藥箱'}
};
const ASSET_SHOP_PAGE_SIZE=25;
function assetShopEntries(categoryKey,sectionKey=null) {
  const category=assetShopCategories[categoryKey];
  if(!category) return [];
  return Object.entries(assetCatalog).filter(([assetId,asset])=>{
    if(!category.catalog.includes(asset.category)||!assetIsForSale(asset)) return false;
    if(categoryKey!=='armory') return true;
    if(sectionKey==='assault_rifle') return assaultRifleAssetIds.has(assetId);
    if(sectionKey==='handgun') return handgunAssetIds.has(assetId);
    if(sectionKey==='shotgun') return shotgunAssetIds.has(assetId);
    if(sectionKey==='sniper_rifle') return sniperRifleAssetIds.has(assetId);
    if(sectionKey==='golden_weapon') return goldenWeaponAssetIds.has(assetId);
    if(sectionKey==='golden_handgun') return goldenHandgunAssetIds.has(assetId);
    if(sectionKey==='golden_shotgun') return goldenShotgunAssetIds.has(assetId);
    if(sectionKey==='golden_sniper') return goldenSniperAssetIds.has(assetId);
    if(sectionKey==='other_weapon') return asset.category==='武器'&&!assaultRifleAssetIds.has(assetId)&&!handgunAssetIds.has(assetId)&&!shotgunAssetIds.has(assetId)&&!sniperRifleAssetIds.has(assetId)&&!goldenWeaponAssetIds.has(assetId)&&!goldenHandgunAssetIds.has(assetId)&&!goldenShotgunAssetIds.has(assetId)&&!goldenSniperAssetIds.has(assetId);
    if(sectionKey==='ammunition') return asset.category==='彈藥';
    return false;
  });
}
function assetShopCategoryLabel(categoryKey) {
  return assetShopCategories[categoryKey]?.label||'資產';
}
function assetShopCategoryRow(token,selectedCategory=null) {
  const menu=new StringSelectMenuBuilder().setCustomId(`asset_shop_category:${token}`).setPlaceholder('先選擇資產分類').addOptions(
    [...Object.entries(assetShopCategories).map(([value,category])=>({
      label:category.label,
      value,
      emoji:category.emoji,
      description:`查看可購買的${category.label}`,
      default:value===selectedCategory
    })),{
      label:'限時資產拍賣',value:'auction',emoji:'🔥',description:'競標系統釋出的稀有資產',default:selectedCategory==='auction'
    }]
  );
  return new ActionRowBuilder().addComponents(menu);
}
function assetShopArmorySectionRow(token,selectedSection=null) {
  const menu=new StringSelectMenuBuilder().setCustomId(`asset_shop_armory_section:${token}`).setPlaceholder('選擇武器商城分類').addOptions(
    Object.entries(armoryShopSections).map(([value,section])=>({
      label:section.label,
      value,
      emoji:section.emoji,
      description:section.description,
      default:value===selectedSection
    }))
  );
  return new ActionRowBuilder().addComponents(menu);
}
function assetShopPageInfo(categoryKey,page=0,sectionKey=null) {
  const entries=assetShopEntries(categoryKey,sectionKey),pageCount=Math.max(1,Math.ceil(entries.length/ASSET_SHOP_PAGE_SIZE));
  return {entries,pageCount,page:Math.min(Math.max(0,page),pageCount-1)};
}
function assetShopProductRow(token,categoryKey,page=0,selectedAssetId=null,sectionKey=null) {
  const info=assetShopPageInfo(categoryKey,page,sectionKey),start=info.page*ASSET_SHOP_PAGE_SIZE;
  const options=info.entries.slice(start,start+ASSET_SHOP_PAGE_SIZE).map(([assetId,asset])=>({
    label:asset.name.slice(0,100),
    value:assetId,
    description:`${asset.rarity||'一般'}｜${fmt(asset.price)} 金幣`.slice(0,100),
    default:assetId===selectedAssetId
  }));
  const menu=new StringSelectMenuBuilder()
    .setCustomId(`asset_shop_product:${token}:${info.page}`)
    .setPlaceholder(`選擇${sectionKey?armoryShopSections[sectionKey]?.label:assetShopCategoryLabel(categoryKey)}商品（第 ${info.page+1}/${info.pageCount} 頁）`)
    .addOptions(options);
  return new ActionRowBuilder().addComponents(menu);
}
function assetShopNavigationRow(token,categoryKey,page=0,sectionKey=null) {
  const info=assetShopPageInfo(categoryKey,page,sectionKey);
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`asset_shop_page:${token}:${categoryKey}:${info.page-1}`).setLabel('上一頁').setEmoji('⬅️').setStyle(ButtonStyle.Secondary).setDisabled(info.page<=0),
    new ButtonBuilder().setCustomId(`asset_shop_page_info:${token}`).setLabel(`${info.page+1} / ${info.pageCount}`).setStyle(ButtonStyle.Secondary).setDisabled(true),
    new ButtonBuilder().setCustomId(`asset_shop_page:${token}:${categoryKey}:${info.page+1}`).setLabel('下一頁').setEmoji('➡️').setStyle(ButtonStyle.Secondary).setDisabled(info.page>=info.pageCount-1)
  );
}
function weaponAmmoQuantityRow(purchaseToken,selected=1) {
  const options=[1,5,10,20,50].map(quantity=>({
    label:quantity===1?'共 1 箱（隨槍免費附贈）':`共 ${quantity} 箱（加購 ${quantity-1} 箱）`,
    value:String(quantity),
    description:quantity===1?'不加購額外彈藥':`第 1 箱免費，另外購買 ${quantity-1} 箱`,
    default:quantity===selected
  }));
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`asset_purchase_ammo:${purchaseToken}`).setPlaceholder('選擇購槍時要取得幾箱彈藥').addOptions(options)
  );
}
function ammoPurchaseQuantityRow(purchaseToken,selected=1) {
  const options=[1,5,10,20,50].map(quantity=>({
    label:`購買 ${quantity} 箱`,
    value:String(quantity),
    description:`一次購入 ${quantity} 箱通用子彈`,
    default:quantity===selected
  }));
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`asset_purchase_quantity:${purchaseToken}`).setPlaceholder('選擇要購買幾箱彈藥').addOptions(options)
  );
}
function assetShopComponents(token,categoryKey=null,page=0,selectedAssetId=null,purchaseToken=null,sectionKey=null) {
  const rows=[assetShopCategoryRow(token,categoryKey)];
  if(categoryKey==='armory') rows.push(assetShopArmorySectionRow(token,sectionKey));
  if(categoryKey) {
    if(categoryKey!=='armory'||sectionKey) rows.push(assetShopProductRow(token,categoryKey,page,selectedAssetId,sectionKey));
    if(assetShopPageInfo(categoryKey,page,sectionKey).pageCount>1) rows.push(assetShopNavigationRow(token,categoryKey,page,sectionKey));
  }
  if(purchaseToken) {
    const offer=assetPurchaseOffers.get(purchaseToken),asset=offer?assetCatalog[offer.assetId]:null;
    if(asset?.category==='武器') rows.push(weaponAmmoQuantityRow(purchaseToken,offer.ammoBoxes||1));
    else if(asset?.category==='彈藥') rows.push(ammoPurchaseQuantityRow(purchaseToken,offer.quantity||1));
    rows.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`asset_purchase_confirm:${purchaseToken}`).setLabel('確認購買').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`asset_purchase_cancel:${purchaseToken}`).setLabel('取消').setEmoji('❌').setStyle(ButtonStyle.Danger)
    ));
  }
  return rows;
}
function createAssetShopSession(g,u) {
  const token=Math.random().toString(36).slice(2,10);
  assetShopSessions.set(token,{guildId:g,userId:u,categoryKey:null,page:0,assetId:null});
  setTimeout(()=>assetShopSessions.delete(token),10*60*1000);
  return token;
}
function assetShopLandingComponents(token) {
  return [assetShopCategoryRow(token),new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`asset_shop_inventory:${token}`).setLabel('我的資產').setEmoji('💎').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`asset_shop_refresh:${token}`).setLabel('重新整理商城').setEmoji('🔄').setStyle(ButtonStyle.Secondary)
  )];
}
function assetShopLandingPayload(g,u) {
  const token=createAssetShopSession(g,u);
  return {embeds:[assetShopOverviewEmbed()],components:assetShopLandingComponents(token)};
}
function assetPurchasePreviewEmbed(g,u,assetId,categoryKey,ammoBoxes=1,quantity=1) {
  const asset=assetCatalog[assetId],owned=assetQuantity(g,u,assetId);
  const buffId=owned?ensureAssetBuff(g,u,assetId):asset.buff||null;
  const buffPreview=asset.combatItem
    ? `**${assetBuffs.combat.name}**\n${asset.description}`
    : buffId?`**${assetBuffLabel(assetId,buffId)}**\n${assetBuffDescription(assetId,buffId)}`:'購買完成後隨機抽取一項永久增益。';
  const ammoId=asset.category==='武器'?weaponAmmoIdForAsset(assetId):null,ammo=ammoId?assetCatalog[ammoId]:null;
  const normalizedAmmoBoxes=ammo?Math.max(1,ammoBoxes):0;
  const extraAmmoBoxes=ammo?normalizedAmmoBoxes-1:0;
  const ammoCost=ammo?extraAmmoBoxes*ammo.price:0;
  const total=asset.price*quantity+ammoCost;
  const ammoText=ammo
    ? `\n\n🎁 彈藥搭配\n${ammo.name}：**共 ${normalizedAmmoBoxes} 箱**\n第 1 箱免費附贈｜額外加購：**${extraAmmoBoxes} 箱**\n彈藥加購金額：**${fmt(ammoCost)}**`
    : '';
  const hasImage=Boolean(asset.image||asset.images?.length);
  return new EmbedBuilder().setColor(0xF5B942).setTitle(`🔑 ${asset.name}`).setDescription(`分類：**${assetShopCategoryLabel(categoryKey)}**\n稀有度：**${asset.rarity||'一般'}**\n商品單價：**${fmt(asset.price)}**\n數量：**${quantity}**\n總價：**${fmt(total)}**\n目前持有：**${owned}**\n目前金庫：**${fmt(balance(g,u))}**${assetSaleWindowText(asset)}${ammoText}\n\n${asset.description}\n\n${asset.combatItem?'🔫 裝備用途':'🎲 資產增益'}\n${buffPreview}\n\n${hasImage?'圖片已即時顯示於下方。':'🖼️ 此商品尚未配置圖片素材。'}確認後才會扣款；本次確認於 **5 分鐘**後失效。`);
}
function assetShopOverviewEmbed(categoryKey=null,page=0,sectionKey=null) {
  if(!categoryKey) return new EmbedBuilder().setColor(0xD4AF37).setTitle('🏛️ 資產商城｜互動採購中心').setDescription('請先從下拉選單選擇分類，再選擇商品。\n\n商品被選取後，名稱、售價、用途與圖片會立即顯示；確認前不會扣除金幣。\n\n💎 使用「我的資產」查看收藏與總值；使用「重新整理商城」可隨時返回此分類首頁。\n\n分類：**房地產／碼頭・船位／汽車／飛行器／列車／客運巴士／卡車／機車／船隻／武器與彈藥／限時資產拍賣**');
  if(categoryKey==='armory'&&!sectionKey) return new EmbedBuilder().setColor(0x1565C0).setTitle('🔫 武器與彈藥').setDescription('請從第二個下拉選單選擇：**突擊步槍／手槍／狙擊槍／黃金武器／黃金手槍／黃金狙擊槍／其他武器／彈藥**。\n\n選擇分類後，第三個下拉選單會顯示該分類的槍械或彈藥。');
  const info=assetShopPageInfo(categoryKey,page,sectionKey),start=info.page*ASSET_SHOP_PAGE_SIZE;
  const list=info.entries.slice(start,start+ASSET_SHOP_PAGE_SIZE).map(([,asset])=>`• ${asset.name}｜**${fmt(asset.price)}**${asset.saleEndsAt?`｜⏳ <t:${Math.floor(asset.saleEndsAt/1000)}:R>`:''}`).join('\n');
  const title=sectionKey?`${armoryShopSections[sectionKey].emoji} ${armoryShopSections[sectionKey].label}`:`${assetShopCategories[categoryKey].emoji} ${assetShopCategoryLabel(categoryKey)}`;
  return new EmbedBuilder().setColor(0x1565C0).setTitle(title).setDescription(`${list||'此分類目前沒有可購買商品。'}\n\n請使用${sectionKey?'第三個':'第二個'}下拉選單選擇商品。`);
}
const assetImageHistory=new Map();
function assetDisplayImage(asset,assetId='asset') {
  const paths=asset?.images?.length?asset.images:asset?.image?[asset.image]:[];
  if(!paths.length) return null;
  if(!asset.randomImage||paths.length===1) return paths[0];
  const previous=assetImageHistory.get(assetId);
  let next=Number.isInteger(previous)
    ? Math.floor(Math.random()*(paths.length-1))
    : Math.floor(Math.random()*paths.length);
  if(Number.isInteger(previous)&&next>=previous) next+=1;
  assetImageHistory.set(assetId,next);
  return paths[next];
}
function assetMediaPayload(embed,assetId,asset) {
  const allPaths=asset.images?.length?asset.images:asset.image?[asset.image]:[];
  const paths=asset.randomImage&&allPaths.length?[assetDisplayImage(asset,assetId)]:allPaths;
  if(!paths.length) return {embeds:[embed]};
  const names=paths.map((path,index)=>`${assetId}_${index+1}${extname(path)||'.jpg'}`);
  const files=paths.map((path,index)=>new AttachmentBuilder(assetPath(path),{name:names[index]}));
  embed.setImage(`attachment://${names[0]}`);
  const color=embed.data.color||0x1565C0;
  const embeds=[embed,...names.slice(1).map((name,index)=>new EmbedBuilder().setColor(color).setTitle(`${asset.name}｜空間照片 ${index+2}`).setImage(`attachment://${name}`))];
  return {embeds,files};
}
function assetAuctionStartPrice(asset) {
  return Math.max(ASSET_AUCTION_MIN_START_PRICE,Math.ceil((asset.price*2)/ASSET_AUCTION_MIN_INCREMENT)*ASSET_AUCTION_MIN_INCREMENT);
}
function activeAssetAuction() {
  return db.prepare("SELECT * FROM asset_auctions WHERE status='active' ORDER BY id DESC LIMIT 1").get()||null;
}
function assetAuctionById(auctionId) {
  if(!Number.isSafeInteger(auctionId)||auctionId<1) return null;
  return db.prepare('SELECT * FROM asset_auctions WHERE id=?').get(auctionId)||null;
}
function minimumAssetAuctionBid(auction) {
  if(!auction.current_bid) return auction.start_price;
  const increment=Math.max(ASSET_AUCTION_MIN_INCREMENT,Math.ceil((auction.current_bid*ASSET_AUCTION_MIN_INCREMENT_RATE)/ASSET_AUCTION_MIN_INCREMENT)*ASSET_AUCTION_MIN_INCREMENT);
  return auction.current_bid+increment;
}
function settleAssetAuction(auctionId,now=Date.now()) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const auction=db.prepare("SELECT * FROM asset_auctions WHERE id=? AND status='active'").get(auctionId);
    if(!auction||auction.ends_at>now) {
      db.exec('COMMIT');
      return null;
    }
    const asset=assetCatalog[auction.asset_id];
    if(!asset) throw new Error(`拍賣資產不存在：${auction.asset_id}`);
    if(auction.current_bidder_id&&auction.current_bid>0) {
      const winnerGuildId=auction.current_bidder_guild_id||auction.guild_id;
      ensureWallet(winnerGuildId,auction.current_bidder_id);
      addAssetQuantity(winnerGuildId,auction.current_bidder_id,auction.asset_id,1);
      ensureAssetBuff(winnerGuildId,auction.current_bidder_id,auction.asset_id);
      const current=balance(winnerGuildId,auction.current_bidder_id);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
        .run(winnerGuildId,auction.current_bidder_id,0,current,'auction_win',auction.current_bidder_id,`限時資產拍賣得標：${asset.name}｜成交 ${fmt(auction.current_bid)}｜託管金幣直接回收`);
      db.prepare("UPDATE asset_auctions SET status='completed',winner_id=current_bidder_id,final_price=current_bid,settled_at=? WHERE id=? AND status='active'")
        .run(now,auction.id);
    } else {
      db.prepare("UPDATE asset_auctions SET status='expired',settled_at=? WHERE id=? AND status='active'").run(now,auction.id);
    }
    db.exec('COMMIT');
    return db.prepare('SELECT * FROM asset_auctions WHERE id=?').get(auction.id);
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function retireLegacyAssetAuctions(now=Date.now()) {
  const legacyAuctions=db.prepare("SELECT * FROM asset_auctions WHERE status='active'").all()
    .filter(auction=>retiredAuctionLimitedVehicleIds.includes(auction.asset_id)||!auctionLimitedVehicleIds.includes(auction.asset_id));
  if(!legacyAuctions.length) return 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const expire=db.prepare("UPDATE asset_auctions SET status='expired',settled_at=?,closed_announced_at=?,superseded_at=? WHERE id=? AND status='active'");
    for(const auction of legacyAuctions) {
      if(auction.current_bidder_id&&auction.current_bid>0) {
        const assetName=assetCatalog[auction.asset_id]?.name||auction.asset_id;
        changeBalanceUnlocked(auction.current_bidder_guild_id||auction.guild_id,auction.current_bidder_id,auction.current_bid,'auction_legacy_refund',null,`${assetName}｜舊批次暫停換新，退回拍賣託管`);
      }
      expire.run(now,now,now,auction.id);
    }
    db.exec('COMMIT');
    return legacyAuctions.length;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function createAssetAuction(g,now=Date.now()) {
  const current=activeAssetAuction();
  if(current) return current;
  const previous=db.prepare('SELECT asset_id FROM asset_auctions ORDER BY id DESC LIMIT 1').get();
  const previousIndex=previous?assetAuctionPool.indexOf(previous.asset_id):-1;
  const assetId=assetAuctionPool[(previousIndex+1+assetAuctionPool.length)%assetAuctionPool.length],asset=assetCatalog[assetId];
  if(!asset||!asset.image) throw new Error(`拍賣輪替資產缺少資料或圖片：${assetId}`);
  try {
    const result=db.prepare('INSERT INTO asset_auctions(guild_id,asset_id,start_price,starts_at,ends_at) VALUES(?,?,?,?,?)')
      .run(g,assetId,assetAuctionStartPrice(asset),now,now+ASSET_AUCTION_DURATION_MS);
    return assetAuctionById(Number(result.lastInsertRowid));
  } catch(error) {
    const concurrent=activeAssetAuction();
    if(concurrent) return concurrent;
    throw error;
  }
}
function ensureActiveAssetAuction(g,now=Date.now()) {
  const current=activeAssetAuction();
  if(current&&current.ends_at<=now) settleAssetAuction(current.id,now);
  return activeAssetAuction()||createAssetAuction(g,now);
}
function placeAssetAuctionBid(g,u,auctionId,amount,now=Date.now()) {
  if(!Number.isSafeInteger(amount)||amount<1) throw new Error('出價必須是 JavaScript 安全範圍內的正整數');
  db.exec('BEGIN IMMEDIATE');
  try {
    const auction=db.prepare("SELECT * FROM asset_auctions WHERE id=? AND status='active'").get(auctionId);
    if(!auction) throw new Error('這場拍賣已經結束，請重新整理');
    if(auction.ends_at<=now) throw new Error('拍賣時間已結束，等待系統結標中');
    const minimum=minimumAssetAuctionBid(auction);
    if(amount<minimum) throw new Error(`最低出價為 ${fmt(minimum)}`);
    const ownLeadingBid=auction.current_bidder_id===u&&(auction.current_bidder_guild_id||auction.guild_id)===g?auction.current_bid:0;
    const previousBidderId=auction.current_bidder_id&&auction.current_bidder_id!==u?auction.current_bidder_id:null;
    const previousBid=previousBidderId?auction.current_bid:0;
    const escrowNeeded=amount-ownLeadingBid;
    if(balance(g,u)<escrowNeeded) throw new Error(`金庫不足，本次還需要託管 ${fmt(escrowNeeded)}`);
    if(auction.current_bidder_id&&auction.current_bidder_id!==u) {
      changeBalanceUnlocked(auction.current_bidder_guild_id||auction.guild_id,auction.current_bidder_id,auction.current_bid,'auction_bid_refund',u,`${assetCatalog[auction.asset_id].name}｜被超標，退回拍賣託管`);
    }
    changeBalanceUnlocked(g,u,-escrowNeeded,'auction_bid_escrow',u,`${assetCatalog[auction.asset_id].name}｜限時拍賣出價託管 ${fmt(amount)}`);
    const extended=auction.ends_at-now<=ASSET_AUCTION_EXTENSION_MS;
    const endsAt=extended?Math.max(auction.ends_at,now+ASSET_AUCTION_EXTENSION_MS):auction.ends_at;
    db.prepare('UPDATE asset_auctions SET current_bid=?,current_bidder_id=?,current_bidder_guild_id=?,bid_count=bid_count+1,ends_at=? WHERE id=? AND status=\'active\'')
      .run(amount,u,g,endsAt,auction.id);
    db.prepare('INSERT INTO asset_auction_bids(auction_id,guild_id,bidder_id,amount) VALUES(?,?,?,?)').run(auction.id,g,u,amount);
    db.exec('COMMIT');
    return {auction:assetAuctionById(auction.id),amount,escrowNeeded,extended,next:balance(g,u),previousBidderId,previousBid,assetId:auction.asset_id};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function assetAuctionEmbed(g,u,auction,notice='') {
  const asset=assetCatalog[auction.asset_id],minimum=minimumAssetAuctionBid(auction);
  const current=auction.current_bid>0?`**${fmt(auction.current_bid)}**`:'尚無出價';
  const leader=auction.current_bidder_id?`<@${auction.current_bidder_id}>`:'尚無領先者';
  const walletText=u?`\n\n你的金庫：**${fmt(balance(g,u))}**`:'';
  const limitedVehicleText=asset.auctionOnly?`\n🏁 **${asset.auctionSeries||'限量競標載具'}**｜本款僅透過系統拍賣輪替取得，得標後永久收藏。`:'';
  return new EmbedBuilder().setColor(0xFF6D00).setTitle(`🔥 限時資產拍賣｜${asset.name}`)
    .setDescription(`${notice?`${notice}\n\n`:''}${asset.description}${limitedVehicleText}\n\n稀有度：**${asset.rarity||'一般'}**\n起標價：**${fmt(auction.start_price)}**\n目前最高價：${current}\n目前領先：${leader}\n累計出價：**${auction.bid_count} 次**\n最低下一標：**${fmt(minimum)}**\n結束時間：<t:${Math.floor(auction.ends_at/1000)}:F>（<t:${Math.floor(auction.ends_at/1000)}:R>）${walletText}\n\n出價會立即託管；被超標時完整退款。得標款由系統回收，不會進入賭場寶庫。最後 5 分鐘出價會延長 5 分鐘。`)
    .setFooter({text:'全系統同時只有一場系統拍賣｜請只輸入能負擔的安全整數金額'});
}
function assetAuctionComponents(token,u,auction) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`asset_auction_bid:${u}:${auction.id}:${token}`).setLabel(`出價｜最低 ${fmt(minimumAssetAuctionBid(auction))}`).setEmoji('💰').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`asset_auction_refresh:${u}:${token}`).setLabel('重新整理').setEmoji('🔄').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`asset_auction_shop:${u}:${token}`).setLabel('返回資產商城').setEmoji('🏛️').setStyle(ButtonStyle.Secondary)
  )];
}
function assetAuctionPayload(g,u,token,notice='') {
  const auction=ensureActiveAssetAuction(g),asset=assetCatalog[auction.asset_id],embed=assetAuctionEmbed(g,u,auction,notice);
  return {...assetMediaPayload(embed,auction.asset_id,asset),components:assetAuctionComponents(token,u,auction)};
}
function assetAuctionBidModal(auction) {
  const minimum=minimumAssetAuctionBid(auction);
  const input=new TextInputBuilder().setCustomId('amount').setLabel(`出價金額｜最低 ${fmt(minimum)}`).setPlaceholder(String(minimum)).setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(16).setRequired(true);
  return new ModalBuilder().setCustomId(`asset_auction_bid_modal:${auction.id}`).setTitle('🔥 限時資產拍賣出價').addComponents(new ActionRowBuilder().addComponents(input));
}
let assetAuctionProcessing=false;
async function processAssetAuctions() {
  if(assetAuctionProcessing) return;
  assetAuctionProcessing=true;
  try {
    const now=Date.now(),guildIds=new Set([...client.guilds.cache.keys(),...db.prepare('SELECT DISTINCT guild_id FROM asset_auctions').all().map(row=>row.guild_id)]);
    const retired=retireLegacyAssetAuctions(now);
    if(retired) console.log(`已下架 ${retired} 場舊版限時拍賣，並完成託管退款`);
    for(const auction of db.prepare("SELECT id FROM asset_auctions WHERE status='active' AND ends_at<=? ORDER BY ends_at").all(now)) settleAssetAuction(auction.id,now);
    const auctionOwnerId=db.prepare('SELECT guild_id FROM asset_auctions ORDER BY id DESC LIMIT 1').get()?.guild_id||[...guildIds].sort()[0];
    if(auctionOwnerId) ensureActiveAssetAuction(auctionOwnerId,now);
  } finally {
    assetAuctionProcessing=false;
  }
}
function rentalSuiteSelectRow(token,selected=null) {
  const menu=new StringSelectMenuBuilder().setCustomId(`rental_suite_select:${token}`).setPlaceholder('選擇想入住的日租套房').addOptions(
    Object.entries(rentalSuiteVariants).map(([value,variant])=>({label:variant.name,description:variant.description.slice(0,100),value,default:value===selected}))
  );
  return new ActionRowBuilder().addComponents(menu);
}
function carBlindBoxCatalogRow(packId='standard',selected=null) {
  const pack=blindBoxPacks[packId]||blindBoxPacks.standard;
  const visibleIds=blindBoxPackPublicIds(packId);
  const menu=new StringSelectMenuBuilder().setCustomId(`car_blindbox_catalog:${packId}`).setPlaceholder('選擇車款查看圖片與增益').addOptions(
    visibleIds.map(assetId=>{
      const asset=assetCatalog[assetId];
      return {label:asset.name.replace(/^[^A-Za-z0-9\u3400-\u9FFF]+/u,'').slice(0,100),description:`${asset.rarity}｜${blindBoxChanceLabel(assetId,packId)}｜${assetBuffs[asset.buff].name}`.slice(0,100),value:assetId,default:assetId===selected};
    })
  );
  return new ActionRowBuilder().addComponents(menu);
}
const assetBuffs={
  getaway:{name:'💨 極速逃脫',description:'搶銀行成功率 +2%（資產效果合計最高 +20%）',heist:2},
  stamina:{name:'⚡ 豪華休息區',description:'每日體力上限 +10（資產效果合計最高 +100）',stamina:10},
  work:{name:'💼 生意門路',description:'工作收入 +10%（資產效果合計最高 +75%）',work:0.10},
  casino:{name:'🍀 幸運收藏',description:'賭場獲勝派彩 +5%（資產效果合計最高 +60%）',casino:0.05},
  discount:{name:'🏷️ 尊榮會員',description:'商城額外折扣 5%（資產效果合計最高 30%）',discount:0.05},
  combat:{name:'🔫 戰術裝備',description:'用於搶劫、警方行動與賭場保全交戰；不提供被動經濟增益。'},
  transport:{name:'🚆 鐵路營運車隊',description:'開始鐵路班次時自動套用持有列車中最高的營收加成；重複列車不疊加。'},
  freight:{name:'🚛 物流貨運車隊',description:'開始物流任務時自動套用持有卡車中最高的營收加成；重複卡車不疊加。'},
  haunted_fortune:{name:'👻 鬼王護駕',description:'搶銀行成功率 +15%。',heist:15},
  haunted_energy:{name:'🩸 陰氣灌體',description:'每日體力上限 +100。',stamina:100},
  haunted_work:{name:'🕯️ 鬼差代班',description:'工作收入 +60%。',work:0.60},
  haunted_jackpot:{name:'🎰 賭鬼附身',description:'賭場獲勝派彩 +50%。',casino:0.50},
  haunted_exhaustion:{name:'💀 鬼壓床',description:'每日體力上限 -150（最低仍保留 20）。',stamina:-150},
  haunted_poverty:{name:'🕳️ 窮神入住',description:'工作收入 -60%。',work:-0.60},
  haunted_curse:{name:'🧿 厲鬼詛咒',description:'賭場獲勝派彩 -50%。',casino:-0.50}
};
const standardAssetBuffIds=['getaway','stamina','work','casino','discount'];
const vehicleModCatalog={
  engine:{label:'引擎',emoji:'⚙️',column:'engine_id',options:{
    stock:{name:'原廠引擎',price:0,race:0,heist:0,speed:0,acceleration:0},
    stage1:{name:'Stage 1 電腦調校',price:80000,race:0.35,heist:1,speed:1,acceleration:1},
    stage2:{name:'Stage 2 渦輪強化',price:220000,race:0.8,heist:2,speed:1,acceleration:2},
    stage3:{name:'Stage 3 賽道引擎',price:500000,race:1.4,heist:3,speed:2,acceleration:2}
  }},
  wheels:{label:'輪框',emoji:'🛞',column:'wheels_id',options:{
    stock:{name:'原廠輪框',price:0,race:0,handling:0},
    te37:{name:'Volk TE37 鍛造輪框',price:60000,race:0.12,handling:1},
    bbs_lm:{name:'BBS LM 多片式輪框',price:85000,race:0.16,handling:1},
    forged:{name:'競技輕量鍛造輪框',price:120000,race:0.24,acceleration:1,handling:1}
  }},
  spoiler:{label:'尾翼',emoji:'🪽',column:'spoiler_id',options:{
    stock:{name:'原廠尾翼',price:0,race:0}
  }},
  paint:{label:'烤漆',emoji:'🎨',column:'paint_id',options:{
    factory:{name:'原廠車色',price:0},white:{name:'珍珠白',price:15000},black:{name:'曜石黑',price:15000},
    yellow:{name:'競速黃',price:18000},red:{name:'烈焰紅',price:18000},blue:{name:'電光藍',price:18000},
    purple:{name:'午夜紫',price:25000},green:{name:'翡翠綠',price:25000}
  }},
  widebody:{label:'寬體',emoji:'🏁',column:'widebody_id',options:{
    stock:{name:'原廠車身',price:0,race:0},
    liberty_walk:{name:'Liberty Walk 寬體',price:180000,race:0.28,handling:1},
    rocket_bunny:{name:'Rocket Bunny 寬體',price:220000,race:0.36,acceleration:1,handling:1},
    competition:{name:'賽事級空力寬體',price:350000,race:0.55,speed:1,handling:2}
  }},
  suspension:{label:'懸吊',emoji:'🔩',column:'suspension_id',options:{
    stock:{name:'原廠懸吊',price:0,race:0},
    street:{name:'街道短彈簧',price:50000,race:0.15,handling:1},
    sport:{name:'運動型避震器',price:140000,race:0.4,handling:1},
    race:{name:'賽事全可調懸吊',price:300000,race:0.8,handling:2}
  }}
};
const modifiableVehicleCategories=new Set(['汽車','機車']);
const defaultVehicleMods={paint_id:'factory',wheels_id:'stock',spoiler_id:'stock',widebody_id:'stock',engine_id:'stock',suspension_id:'stock',total_spent:0};
function vehicleMods(g,u,assetId) {
  return db.prepare('SELECT * FROM vehicle_mods WHERE guild_id=? AND user_id=? AND asset_id=?').get(g,u,assetId)||{...defaultVehicleMods,guild_id:g,user_id:u,asset_id:assetId};
}
function vehicleModOption(category,optionId) {
  return vehicleModCatalog[category]?.options[optionId]||null;
}
const vehicleModNameOverrides={
  rocket_bunny_rx7:{
    wheels:{bbs_lm:'Work Meister S1 三片式輪框'},
    widebody:{
      liberty_walk:'RE Amemiya 街道賽道套件',
      rocket_bunny:'Rocket Bunny 寬體',
      competition:'VeilSide Fortune 寬體'
    }
  }
};
function vehicleModOptionName(assetId,category,optionId) {
  return vehicleModNameOverrides[assetId]?.[category]?.[optionId]||vehicleModOption(category,optionId)?.name||optionId;
}
function vehicleHasVisualMods(assetId) {
  return existsSync(resolve(process.cwd(),'assets','mod_layers',assetId,'presets'));
}
function ownedVisualModVehicles(g,u) {
  return assetsOf(g,u).filter(row=>{
    const asset=assetCatalog[row.asset_id];
    return asset&&modifiableVehicleCategories.has(asset.category)&&vehicleHasVisualMods(row.asset_id);
  });
}
const vehicleExteriorModCategories=new Set(['paint','wheels','spoiler','widebody']);
function vehicleVisualConfigSupported(assetId,selections) {
  const root=resolve(process.cwd(),'assets','mod_layers',assetId);
  const paint=selections.paint||'factory',widebody=selections.widebody||'stock',wheels=selections.wheels||'stock',spoiler=selections.spoiler||'stock';
  const exact=resolve(root,'presets',`${paint}_${widebody}_${wheels}_${spoiler}.png`);
  if(existsSync(exact)) return true;
  const kitBase=resolve(root,'presets',`${paint}_${widebody}_stock_stock.png`);
  const stockBase=resolve(root,'presets',`${paint}_stock_stock_stock.png`);
  const paintAvailable=paint==='factory'||existsSync(resolve(root,'paint',`${paint}.png`))||existsSync(resolve(root,'body_mask.png'));
  const wheelAvailable=wheels==='stock'||existsSync(resolve(root,'wheels',`${widebody}_${wheels}.png`))||existsSync(resolve(root,'wheels',`${wheels}.png`));
  const spoilerAvailable=spoiler==='stock'||existsSync(resolve(root,'spoiler',`${spoiler}.png`));
  if(existsSync(kitBase)) return wheelAvailable&&spoilerAvailable;
  const widebodyAvailable=widebody==='stock'||existsSync(resolve(root,'widebody',`${widebody}.png`));
  return (existsSync(stockBase)||paintAvailable)&&widebodyAvailable&&wheelAvailable&&spoilerAvailable;
}
function vehicleModSelections(g,u,assetId,pending=null) {
  const row=vehicleMods(g,u,assetId),result={};
  for(const [category,definition] of Object.entries(vehicleModCatalog)) {
    const selected=row[definition.column];
    result[category]=definition.options[selected]?selected:Object.keys(definition.options)[0];
  }
  if(pending?.category&&vehicleModCatalog[pending.category]?.options[pending.optionId]) result[pending.category]=pending.optionId;
  return result;
}
function vehicleModPerformance(g,u,assetId,pending=null) {
  const selections=vehicleModSelections(g,u,assetId,pending),total={race:0,heist:0,speed:0,acceleration:0,handling:0};
  for(const [category,optionId] of Object.entries(selections)) {
    const option=vehicleModOption(category,optionId)||{};
    for(const key of Object.keys(total)) total[key]+=option[key]||0;
  }
  return total;
}
function vehicleModRatings(g,u,assetId,pending=null) {
  const asset=assetCatalog[assetId]||{},mods=vehicleModPerformance(g,u,assetId,pending);
  const priceBase=Math.max(1,Math.min(4,Math.round(Math.log10(Math.max(10000,asset.price||10000))-3.6)));
  const rarityBase={稀有:1,史詩:1,傳說:2,神話:2,限定:2,傳說隱藏:2}[asset.rarity]||0;
  const base=Math.max(1,Math.min(5,priceBase+rarityBase));
  return {
    speed:Math.max(1,Math.min(5,base+Math.min(2,mods.speed))),
    acceleration:Math.max(1,Math.min(5,Math.max(1,base-1)+Math.min(2,mods.acceleration))),
    handling:Math.max(1,Math.min(5,Math.max(1,base-1)+Math.min(2,mods.handling)))
  };
}
function saveVehicleMods(g,u,assetId,selections,additionalSpend=0) {
  db.prepare(`INSERT INTO vehicle_mods(guild_id,user_id,asset_id,paint_id,wheels_id,spoiler_id,widebody_id,engine_id,suspension_id,total_spent)
    VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(guild_id,user_id,asset_id) DO UPDATE SET
    paint_id=excluded.paint_id,wheels_id=excluded.wheels_id,spoiler_id=excluded.spoiler_id,widebody_id=excluded.widebody_id,
    engine_id=excluded.engine_id,suspension_id=excluded.suspension_id,total_spent=vehicle_mods.total_spent+excluded.total_spent,updated_at=CURRENT_TIMESTAMP`)
    .run(g,u,assetId,selections.paint,selections.wheels,selections.spoiler,selections.widebody,selections.engine,selections.suspension,additionalSpend);
}
function purchaseVehicleMod(g,u,assetId,category,optionId) {
  const asset=assetCatalog[assetId],definition=vehicleModCatalog[category],option=vehicleModOption(category,optionId);
  if(!asset||!modifiableVehicleCategories.has(asset.category)) throw new Error('只有車庫中的汽車或機車可以改裝');
  const owned=assetQuantity(g,u,assetId);
  if(!owned) throw new Error('你目前沒有這輛車');
  if(!definition||!option) throw new Error('找不到這項改裝零件');
  const current=vehicleMods(g,u,assetId),currentId=current[definition.column],currentOption=vehicleModOption(category,currentId)||{price:0};
  if(currentId===optionId) throw new Error('這項改裝目前已經裝備中');
  if(vehicleExteriorModCategories.has(category)) {
    const prospective=vehicleModSelections(g,u,assetId);
    prospective[category]=optionId;
    if(!vehicleVisualConfigSupported(assetId,prospective)) throw new Error('這個外觀組合尚未完成圖片素材，本次不會扣款');
  }
  const progressive=category==='engine'||category==='suspension';
  const price=progressive?Math.max(0,option.price-currentOption.price):option.price;
  db.exec('BEGIN IMMEDIATE');
  try {
    const wallet=ensureWallet(g,u);
    if(wallet<price) throw new Error(`金幣不足，需要 ${fmt(price)}`);
    const next=wallet-price,selections=vehicleModSelections(g,u,assetId);
    selections[category]=optionId;
    saveVehicleMods(g,u,assetId,selections,price);
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,g,u);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(g,u,-price,next,'vehicle_mod',u,`改裝 ${asset.name}｜${definition.label}：${vehicleModOptionName(assetId,category,optionId)}`);
    db.exec('COMMIT');
    return {asset,category,option,price,balance:next};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function purchaseVehicleModBundle(g,u,assetId,requested={}) {
  const asset=assetCatalog[assetId];
  if(!asset||!modifiableVehicleCategories.has(asset.category)) throw new Error('只有車庫中的汽車或機車可以改裝');
  const owned=assetQuantity(g,u,assetId);
  if(!owned) throw new Error('你目前沒有這輛車');
  const allowedCategories=['paint','widebody','wheels'];
  const current=vehicleMods(g,u,assetId),selections=vehicleModSelections(g,u,assetId),changes=[];
  for(const category of allowedCategories) {
    const optionId=requested[category];
    if(optionId===undefined) continue;
    const definition=vehicleModCatalog[category],option=vehicleModOption(category,optionId);
    if(!option) throw new Error(`找不到${definition.label}選項`);
    if(selections[category]===optionId) continue;
    selections[category]=optionId;
    changes.push({category,optionId,definition,option,price:option.price||0});
  }
  if(!changes.length) throw new Error('目前沒有需要安裝的新改裝');
  if(!vehicleVisualConfigSupported(assetId,selections)) throw new Error('這個外觀組合尚未完成圖片素材，本次不會扣款');
  const price=changes.reduce((sum,change)=>sum+change.price,0);
  db.exec('BEGIN IMMEDIATE');
  try {
    const wallet=ensureWallet(g,u);
    if(wallet<price) throw new Error(`金幣不足，需要 ${fmt(price)}`);
    const next=wallet-price;
    saveVehicleMods(g,u,assetId,selections,price);
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,g,u);
    const summary=changes.map(change=>`${change.definition.label}：${vehicleModOptionName(assetId,change.category,change.optionId)}`).join('、');
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(g,u,-price,next,'vehicle_mod',u,`網頁改裝 ${asset.name}｜${summary}`);
    db.exec('COMMIT');
    return {asset,price,balance:next,selections,changes:changes.map(change=>({category:change.category,optionId:change.optionId,name:vehicleModOptionName(assetId,change.category,change.optionId)}))};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
const vehicleAssetCategories=new Set(['汽車','機車','飛行器','郵輪']);
const vehicleRarityBuffMultipliers={史詩:1.1,傳說:1.2,傳說隱藏:1.2};
const assetBuffPower=assetId=>{
  const asset=assetCatalog[assetId];
  if(!asset) return 1;
  const basePower=asset.buffMultiplier??(asset.wheelPrize?2:1);
  if(!vehicleAssetCategories.has(asset.category)) return basePower;
  return basePower*(vehicleRarityBuffMultipliers[asset.rarity]||1);
};
function assetBuffLabel(assetId,buffId) {
  const buff=assetBuffs[buffId];
  const power=assetBuffPower(assetId);
  const multiplier=Number.isInteger(power)?String(power):power.toFixed(1).replace(/\.0$/,'');
  const powerLabel=assetCatalog[assetId]?.wheelPrize&&power===2?'｜🎡 輪盤強化 ×2':power===1.2?'｜傳說強化 ×1.2':power===1.1?'｜史詩強化 ×1.1':power<1?'｜平價房型 ×0.5':power!==1?`｜強力增益 ×${multiplier}`:'';
  return `${buff.name}${powerLabel}`;
}
function assetBuffDescription(assetId,buffId) {
  const asset=assetCatalog[assetId];
  if(buffId==='transport'&&asset?.category==='列車') return `鐵路班次營收 +${Math.round((asset.trainRevenueBonus||0)*100)}%；開始班次時自動使用持有列車中的最高加成，重複列車不疊加。`;
  if(buffId==='freight'&&asset?.category==='卡車') return `物流貨運營收 +${Math.round((asset.truckRevenueBonus||0)*100)}%；開始物流任務時自動使用持有卡車中的最高加成，重複卡車不疊加。`;
  const power=assetBuffPower(assetId);
  if(power===1) return assetBuffs[buffId].description;
  const descriptions={
    getaway:`搶銀行成功率 +${2*power}%（資產效果合計最高 +20%）`,
    stamina:`每日體力上限 +${10*power}（資產效果合計最高 +100）`,
    work:`工作收入 +${10*power}%（資產效果合計最高 +75%）`,
    casino:`賭場獲勝派彩 +${5*power}%（資產效果合計最高 +60%）`,
    discount:`商城額外折扣 ${5*power}%（資產效果合計最高 30%）`
  };
  return descriptions[buffId];
}
function ensureAssetBuff(g,u,assetId,preferredBuffId=null) {
  const owned=assetQuantity(g,u,assetId);
  if(!owned) return null;
  let row=db.prepare('SELECT buff_id FROM asset_bonuses WHERE guild_id=? AND user_id=? AND asset_id=?').get(g,u,assetId);
  if(!row) {
    const buffId=preferredBuffId||assetCatalog[assetId]?.buff||standardAssetBuffIds[Math.floor(Math.random()*standardAssetBuffIds.length)];
    db.prepare('INSERT OR IGNORE INTO asset_bonuses(guild_id,user_id,asset_id,buff_id) VALUES(?,?,?,?)').run(g,u,assetId,buffId);
    row={buff_id:buffId};
  }
  return row.buff_id;
}
function assetBonusRows(g,u) {
  const permanent=assetsOf(g,u).map(row=>({...row,buff_id:ensureAssetBuff(g,u,row.asset_id),temporary:false}));
  const rentals=activeRentalAssets(g,u).map(row=>({...row,buff_id:row.buff_id||assetCatalog[row.asset_id]?.buff||'stamina'}));
  return [...permanent,...rentals];
}
const assetEffectTotal=(g,u,key)=>assetBonusRows(g,u).reduce((total,row)=>total+(assetBuffs[row.buff_id]?.[key]||0)*assetBuffPower(row.asset_id),0);
const assetHeistBonus=(g,u)=>Math.max(-20,Math.min(20,assetEffectTotal(g,u,'heist')));
const assetStaminaBonus=(g,u)=>Math.max(-180,Math.min(100,assetEffectTotal(g,u,'stamina')));
const assetWorkBonus=(g,u)=>Math.max(0.25,Math.min(1.75,1+assetEffectTotal(g,u,'work')));
const assetCasinoBonus=(g,u)=>Math.max(0.25,Math.min(1.60,1+assetEffectTotal(g,u,'casino')));
const assetShopDiscount=(g,u)=>Math.max(-0.30,Math.min(0.30,assetEffectTotal(g,u,'discount')));
function assetsOf(g,u) {
  return db.prepare('SELECT asset_id,quantity FROM player_assets WHERE guild_id=? AND user_id=? AND quantity>0 ORDER BY asset_id').all(g,u);
}
function ownedHeistVehicles(g,u) {
  return assetsOf(g,u)
    .filter(row=>vehicleAssetCategories.has(assetCatalog[row.asset_id]?.category))
    .sort((a,b)=>(assetCatalog[b.asset_id]?.price||0)-(assetCatalog[a.asset_id]?.price||0));
}
function selectedHeistVehicle(heist) {
  if(!heist.vehicleId) return null;
  const owned=ownedHeistVehicles(heist.guildId,heist.leaderId).find(row=>row.asset_id===heist.vehicleId);
  if(!owned) {
    heist.vehicleId=null;
    return null;
  }
  return assetCatalog[owned.asset_id]||null;
}
function selectedHeistVehicleName(heist) {
  return selectedHeistVehicle(heist)?.name||'預設接應車';
}
function selectedHeistVehicleBonus(heist) {
  const asset=selectedHeistVehicle(heist);
  if(!asset) return 0;
  const buffId=ensureAssetBuff(heist.guildId,heist.leaderId,heist.vehicleId);
  const modBonus=vehicleModPerformance(heist.guildId,heist.leaderId,heist.vehicleId).heist;
  return Math.max(0,Math.min(20,(assetBuffs[buffId]?.heist||0)*assetBuffPower(heist.vehicleId)+modBonus));
}
function activeRentalAssets(g,u) {
  const now=Date.now();
  db.prepare('DELETE FROM asset_rentals WHERE expires_at<=?').run(now);
  return db.prepare('SELECT asset_id,1 AS quantity,expires_at,buff_id FROM asset_rentals WHERE guild_id=? AND user_id=? AND expires_at>? ORDER BY expires_at').all(g,u,now).map(row=>({...row,temporary:true}));
}
function buyAsset(g,u,assetId,quantity,ammoBoxes=1) {
  const asset=assetCatalog[assetId];
  if(!asset) throw new Error('找不到這項資產');
  if(!assetIsForSale(asset)) throw new Error(`${asset.name} 的限時販售已結束，目前無法購買`);
  const includedAmmoId=asset.category==='武器'?weaponAmmoIdForAsset(assetId):null;
  const includedAmmoQuantity=includedAmmoId?Math.max(1,Number(ammoBoxes)||1):0;
  const extraAmmoQuantity=includedAmmoId?includedAmmoQuantity-1:0;
  const ammoCost=includedAmmoId?assetCatalog[includedAmmoId].price*extraAmmoQuantity:0;
  const total=asset.price*quantity+ammoCost;
  ensureWallet(g,u);
  if(asset.category==='列車') ensureTrainGarage(g,u);
  db.exec('BEGIN IMMEDIATE');
  try {
    const owned=assetQuantity(g,u,assetId);
    if(asset.unique&&owned>0) throw new Error(`${asset.name} 每位玩家限持有 1 件`);
    if(asset.maxOwned&&owned+quantity>asset.maxOwned) throw new Error(`${asset.name} 每位玩家最多持有 ${asset.maxOwned} 件`);
    if(assetId===SHIPPING_BERTH_EXPANSION_ID&&!ownedShippingDockRows(g,u).length) {
      throw new Error('請先到 /資產商城 購買至少一座碼頭，才能擴建船位');
    }
    if(shippingVesselIds.includes(assetId)) {
      const berth=shippingBerthStatus(g,u);
      if(!berth.docks.length) throw new Error('請先到 /資產商城 購買碼頭，才能購入船舶');
      if(berth.vessels+quantity>berth.capacity) throw new Error(`船位不足（目前船舶 ${berth.vessels}/${berth.capacity}），請先購買船位擴建權`);
    }
    if(asset.category==='列車') {
      const garage=db.prepare('SELECT capacity FROM train_garages WHERE guild_id=? AND user_id=?').get(g,u);
      const used=ownedGarageTrainCount(g,u);
      if(used+quantity>garage.capacity) throw new Error(`列車車庫空間不足（${used}/${garage.capacity}），請先到 /交通事業 擴充車庫`);
    }
    const current=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,u).balance;
    if(current<total) throw new Error(`金幣不足，需要 ${fmt(total)}`);
    const next=current-total;
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,g,u);
    if(asset.temporaryHours) {
      if(quantity!==1) throw new Error('限時房產每次只能租用 1 間');
      const now=Date.now(),activeRental=db.prepare('SELECT expires_at FROM asset_rentals WHERE guild_id=? AND user_id=? AND asset_id=? AND expires_at>?').get(g,u,assetId,now);
      if(asset.randomRentalBuffs&&activeRental) throw new Error('猛鬼套房的效果仍在持續，必須等本次 24 小時租期結束後才能再次入住');
      if(asset.rentalGroup) {
        for(const [otherId,otherAsset] of Object.entries(assetCatalog)) {
          if(otherId!==assetId&&otherAsset.rentalGroup===asset.rentalGroup) db.prepare('DELETE FROM asset_rentals WHERE guild_id=? AND user_id=? AND asset_id=?').run(g,u,otherId);
        }
      }
      const currentExpiry=db.prepare('SELECT expires_at FROM asset_rentals WHERE guild_id=? AND user_id=? AND asset_id=?').get(g,u,assetId)?.expires_at||0;
      const expiresAt=Math.max(now,currentExpiry)+asset.temporaryHours*60*60*1000;
      const buffId=asset.randomRentalBuffs?.[Math.floor(Math.random()*asset.randomRentalBuffs.length)]||asset.buff||'stamina';
      db.prepare('INSERT INTO asset_rentals(guild_id,user_id,asset_id,expires_at,buff_id) VALUES(?,?,?,?,?) ON CONFLICT(guild_id,user_id,asset_id) DO UPDATE SET expires_at=excluded.expires_at,buff_id=excluded.buff_id,rented_at=CURRENT_TIMESTAMP').run(g,u,assetId,expiresAt,buffId);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,u,-total,next,'asset_rental',u,`租用 ${asset.name} 24 小時｜金幣直接銷毀`);
      db.exec('COMMIT'); return {next,total,buffId,temporary:true,expiresAt};
    }
    addAssetQuantity(g,u,assetId,quantity);
    if(includedAmmoId) addAssetQuantity(g,u,includedAmmoId,includedAmmoQuantity);
    const ammoReason=includedAmmoId?`｜含 ${assetCatalog[includedAmmoId].name} x${includedAmmoQuantity}（首箱免費）`:'';
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,u,-total,next,'asset_purchase',u,`購買 ${asset.name} x${quantity}${ammoReason}｜金幣直接銷毀`);
    const buffId=ensureAssetBuff(g,u,assetId);
    db.exec('COMMIT'); return {next,total,buffId,includedAmmoId,includedAmmoQuantity,extraAmmoQuantity,ammoCost};
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
function grantAssetPrize(g,u,assetId,quantity=1,reason='活動獎勵') {
  const asset=assetCatalog[assetId];
  if(!asset) throw new Error('獎勵資產不存在');
  ensureWallet(g,u);
  db.exec('BEGIN IMMEDIATE');
  try {
    addAssetQuantity(g,u,assetId,quantity);
    const buffId=ensureAssetBuff(g,u,assetId);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,u,0,balance(g,u),'asset_prize',u,`${reason}：${asset.name} x${quantity}`);
    db.exec('COMMIT');
    return {asset,buffId};
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
function batchAssetOptions(command) {
  for(const slot of batchAssetSlots) {
    command.addStringOption(option=>option.setName(`資產${slot}`).setDescription('搜尋玩家持有的資產').setRequired(slot===1).setAutocomplete(true));
  }
  for(const slot of batchAssetSlots) {
    command.addIntegerOption(option=>option.setName(`數量${slot}`).setDescription(`資產 ${slot} 的數量，預設為 1`).setMinValue(1).setMaxValue(100));
  }
  return command;
}
function selectedBatchAssets(options) {
  const items=new Map();
  for(const slot of batchAssetSlots) {
    const assetId=options.getString(`資產${slot}`),quantity=options.getInteger(`數量${slot}`);
    if(!assetId) {
      if(quantity!==null) throw new Error(`請選擇資產 ${slot}`);
      continue;
    }
    if(!Object.hasOwn(assetCatalog,assetId)) throw new Error('請從搜尋結果選擇資產');
    if(items.has(assetId)) throw new Error('每項資產只能選一次，請直接填寫總數量');
    items.set(assetId,quantity??1);
  }
  return Array.from(items,([assetId,quantity])=>({assetId,quantity}));
}
function batchAssetDescription(items) {
  return items.map(({assetId,quantity})=>`• ${assetCatalog[assetId].name} × ${quantity}`).join('\n');
}
function validateBatchAssets(g,userId,items,{transfer=false}={}) {
  for(const {assetId,quantity} of items) {
    const asset=assetCatalog[assetId],owned=assetQuantity(g,userId,assetId);
    if(transfer&&asset.nonTransferable) throw new Error(`${asset.name} 是系統配給資產，不能交易`);
    if(owned<quantity) throw new Error(`${asset.name} 持有數量不足，目前只有 ${owned}`);
  }
}
function removeBatchAssets(g,targetId,items,actorId,reason) {
  ensureWallet(g,targetId);
  db.exec('BEGIN IMMEDIATE');
  try {
    validateBatchAssets(g,targetId,items);
    const current=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,targetId).balance;
    const record=db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)');
    for(const {assetId,quantity} of items) {
      const remaining=assetQuantity(g,targetId,assetId)-quantity;
      if(remaining>0) setAssetQuantity(g,targetId,assetId,remaining);
      else removeAsset(g,targetId,assetId);
      record.run(g,targetId,0,current,'admin_asset_remove',actorId,`${reason}｜${assetCatalog[assetId].name} x${quantity}`);
    }
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function adminAdjustAsset(g,targetId,assetId,quantity,action,actorId,reason) {
  const asset=assetCatalog[assetId];
  if(!asset) throw new Error('找不到指定的資產');
  ensureWallet(g,targetId);
  db.exec('BEGIN IMMEDIATE');
  try {
    const owned=assetQuantity(g,targetId,assetId);
    let remaining,buffId=null;
    if(action==='grant') {
      remaining=owned+quantity;
      addAssetQuantity(g,targetId,assetId,quantity);
      buffId=ensureAssetBuff(g,targetId,assetId);
    } else {
      if(owned<quantity) throw new Error(`玩家持有數量不足，目前只有 ${owned}`);
      remaining=owned-quantity;
      if(remaining>0) setAssetQuantity(g,targetId,assetId,remaining);
      else removeAsset(g,targetId,assetId);
    }
    const current=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,targetId).balance;
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(g,targetId,0,current,action==='grant'?'admin_asset_grant':'admin_asset_remove',actorId,`${reason}｜${asset.name} x${quantity}`);
    db.exec('COMMIT');
    return {asset,remaining,buffId};
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
const VEHICLE_RECYCLE_RATE=0.30;
function vehicleRecycleValue(assetId,quantity=1) {
  const asset=assetCatalog[assetId];
  return Math.max(0,Math.floor((asset?.price||0)*VEHICLE_RECYCLE_RATE))*quantity;
}
function recycleVehicleAsset(g,u,assetId,quantity) {
  const asset=assetCatalog[assetId];
  if(!asset||!vehicleAssetCategories.has(asset.category)) throw new Error('回收廠只接受汽車、機車、飛行器與郵輪');
  if(!Number.isInteger(quantity)||quantity<1) throw new Error('回收數量必須至少為 1');
  ensureWallet(g,u);
  db.exec('BEGIN IMMEDIATE');
  try {
    const owned=assetQuantity(g,u,assetId);
    if(owned<quantity) throw new Error(`持有數量不足，目前只有 ${owned}`);
    const remaining=owned-quantity,reward=vehicleRecycleValue(assetId,quantity);
    if(remaining>0) setAssetQuantity(g,u,assetId,remaining);
    else removeAsset(g,u,assetId,{mods:true});
    const current=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,u).balance,next=current+reward;
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,g,u);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(g,u,reward,next,'asset_recycle',u,`回收廠壓成廢鐵：${asset.name} x${quantity}｜返還原價 30%`);
    db.exec('COMMIT');
    return {asset,quantity,remaining,reward,next};
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
function completeAssetTrade(g,sellerId,buyerId,items,price) {
  ensureWallet(g,sellerId); ensureWallet(g,buyerId);
  db.exec('BEGIN IMMEDIATE');
  try {
    validateBatchAssets(g,sellerId,items,{transfer:true});
    const buyerBalance=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,buyerId).balance;
    if(buyerBalance<price) throw new Error('買方金幣不足，交易無法完成');
    const sellerBalance=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,sellerId).balance;
    db.prepare('UPDATE wallets SET balance=balance-?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(price,g,buyerId);
    db.prepare('UPDATE wallets SET balance=balance+?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(price,g,sellerId);
    for(const {assetId,quantity} of items) {
      const remaining=assetQuantity(g,sellerId,assetId)-quantity;
      setAssetQuantity(g,sellerId,assetId,remaining);
      addAssetQuantity(g,buyerId,assetId,quantity);
      if(remaining===0) db.prepare('DELETE FROM asset_bonuses WHERE guild_id=? AND user_id=? AND asset_id=?').run(g,sellerId,assetId);
      ensureAssetBuff(g,buyerId,assetId);
    }
    const tradeAssets=items.map(({assetId,quantity})=>`${assetCatalog[assetId].name} x${quantity}`).join('、');
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,buyerId,-price,buyerBalance-price,'asset_trade',sellerId,`向玩家購買 ${tradeAssets}`);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,sellerId,price,sellerBalance+price,'asset_trade',buyerId,`出售 ${tradeAssets}`);
    db.exec('COMMIT');
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
function createBlackMarketAuction(g,sellerId,assetId,quantity,minimumBid,reservePrice) {
  const asset=assetCatalog[assetId];
  if(!asset) throw new Error('找不到這項資產');
  if(asset.nonTransferable) throw new Error(`${asset.name} 是系統配給資產，不能刊登或交易`);
  if(!Number.isInteger(quantity)||quantity<1) throw new Error('刊登數量必須至少為 1');
  if(!Number.isSafeInteger(minimumBid)||minimumBid<BLACK_MARKET_MIN_BID) throw new Error(`最低競標額至少為 ${fmt(BLACK_MARKET_MIN_BID)}`);
  if(!Number.isSafeInteger(reservePrice)||reservePrice<minimumBid) throw new Error('保留價必須大於或等於最低競標額');
  const buffId=ensureAssetBuff(g,sellerId,assetId),now=Date.now();
  db.exec('BEGIN IMMEDIATE');
  try {
    const owned=assetQuantity(g,sellerId,assetId);
    if(owned<quantity) throw new Error(`持有數量不足，目前只有 ${owned}`);
    const remaining=owned-quantity;
    setAssetQuantity(g,sellerId,assetId,remaining);
    if(remaining<=0) db.prepare('DELETE FROM asset_bonuses WHERE guild_id=? AND user_id=? AND asset_id=?').run(g,sellerId,assetId);
    const result=db.prepare(`INSERT INTO black_market_auctions(
      guild_id,seller_id,asset_id,quantity,buff_id,minimum_bid,reserve_price,starts_at,ends_at
    ) VALUES(?,?,?,?,?,?,?,?,?)`).run(g,sellerId,assetId,quantity,buffId,minimumBid,reservePrice,now,now+BLACK_MARKET_AUCTION_DURATION_MS);
    db.exec('COMMIT');
    return db.prepare('SELECT * FROM black_market_auctions WHERE id=?').get(Number(result.lastInsertRowid));
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function blackMarketAuctionById(auctionId) {
  return db.prepare('SELECT * FROM black_market_auctions WHERE id=?').get(auctionId)||null;
}
function placeBlackMarketBid(g,bidderId,auctionId,amount) {
  if(!Number.isSafeInteger(amount)||amount<BLACK_MARKET_MIN_BID) throw new Error(`競標額至少為 ${fmt(BLACK_MARKET_MIN_BID)}`);
  ensureWallet(g,bidderId);
  const now=Date.now();
  db.exec('BEGIN IMMEDIATE');
  try {
    const auction=db.prepare("SELECT * FROM black_market_auctions WHERE id=? AND guild_id=? AND status='active'").get(auctionId,g);
    if(!auction||auction.ends_at<=now) throw new Error('這場黑市拍賣已結束或不存在');
    if(auction.seller_id===bidderId) throw new Error('不能競標自己匿名刊登的資產');
    const previous=db.prepare('SELECT * FROM black_market_bids WHERE auction_id=? AND bidder_id=? AND refunded_at IS NULL').get(auction.id,bidderId);
    const minimum=previous?previous.amount+BLACK_MARKET_MIN_BID:auction.minimum_bid;
    if(amount<minimum) throw new Error(`你的密封出價至少需為 ${fmt(minimum)}`);
    const extra=amount-(previous?.amount||0),before=balance(g,bidderId);
    if(before<extra) throw new Error(`金幣不足，補足本次密封出價尚需 ${fmt(extra)}`);
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(before-extra,g,bidderId);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(g,bidderId,-extra,before-extra,'black_market_bid_escrow',bidderId,`黑市拍賣 #${auction.id} 密封出價託管`);
    if(previous) db.prepare('UPDATE black_market_bids SET amount=? WHERE id=?').run(amount,previous.id);
    else db.prepare('INSERT INTO black_market_bids(auction_id,guild_id,bidder_id,amount) VALUES(?,?,?,?)').run(auction.id,g,bidderId,amount);
    const extended=auction.ends_at-now<=BLACK_MARKET_AUCTION_EXTENSION_MS;
    const endsAt=extended?Math.max(auction.ends_at,now+BLACK_MARKET_AUCTION_EXTENSION_MS):auction.ends_at;
    db.prepare('UPDATE black_market_auctions SET bid_count=bid_count+?,ends_at=? WHERE id=? AND status=\'active\'').run(previous?0:1,endsAt,auction.id);
    db.exec('COMMIT');
    return {...auction,amount,endsAt,extended};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function cancelBlackMarketAuction(g,sellerId,auctionId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const auction=db.prepare("SELECT * FROM black_market_auctions WHERE id=? AND guild_id=? AND status='active'").get(auctionId,g);
    if(!auction) throw new Error('這場黑市拍賣已結束或不存在');
    if(auction.seller_id!==sellerId) throw new Error('只有匿名刊登者可以取消這場拍賣');
    if(auction.bid_count>0) throw new Error('已有密封出價，為保障競標者權益不能取消');
    addAssetQuantity(g,sellerId,auction.asset_id,auction.quantity);
    ensureAssetBuff(g,sellerId,auction.asset_id,auction.buff_id);
    db.prepare("UPDATE black_market_auctions SET status='cancelled',settled_at=? WHERE id=? AND status='active'").run(Date.now(),auction.id);
    db.exec('COMMIT');
    return auction;
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function settleBlackMarketAuction(auctionId,now=Date.now()) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const auction=db.prepare("SELECT * FROM black_market_auctions WHERE id=? AND status='active'").get(auctionId);
    if(!auction||auction.ends_at>now) { db.exec('COMMIT'); return null; }
    const bids=db.prepare('SELECT * FROM black_market_bids WHERE auction_id=? AND refunded_at IS NULL ORDER BY amount DESC,created_at ASC,id ASC').all(auction.id);
    const winner=bids.find(bid=>bid.amount>=auction.reserve_price)||null;
    for(const bid of bids) {
      if(winner&&bid.id===winner.id) continue;
      const before=balance(auction.guild_id,bid.bidder_id),next=before+bid.amount;
      db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,auction.guild_id,bid.bidder_id);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
        .run(auction.guild_id,bid.bidder_id,bid.amount,next,'black_market_bid_refund',bid.bidder_id,`黑市拍賣 #${auction.id} 未得標密封出價退回`);
      db.prepare('UPDATE black_market_bids SET refunded_at=? WHERE id=?').run(now,bid.id);
    }
    if(!winner) {
      addAssetQuantity(auction.guild_id,auction.seller_id,auction.asset_id,auction.quantity);
      ensureAssetBuff(auction.guild_id,auction.seller_id,auction.asset_id,auction.buff_id);
      db.prepare("UPDATE black_market_auctions SET status='expired',settled_at=? WHERE id=? AND status='active'").run(now,auction.id);
      db.exec('COMMIT');
      return {...auction,status:'expired',winner:null,refundCount:bids.length};
    }
    const commission=Math.max(1,Math.floor(winner.amount*BLACK_MARKET_COMMISSION_RATE));
    const sellerProceeds=winner.amount-commission,sellerBefore=balance(auction.guild_id,auction.seller_id),sellerNext=sellerBefore+sellerProceeds;
    addAssetQuantity(auction.guild_id,winner.bidder_id,auction.asset_id,auction.quantity);
    ensureAssetBuff(auction.guild_id,winner.bidder_id,auction.asset_id,auction.buff_id);
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(sellerNext,auction.guild_id,auction.seller_id);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(auction.guild_id,auction.seller_id,sellerProceeds,sellerNext,'black_market_sale',winner.bidder_id,`黑市拍賣 #${auction.id} 匿名成交`);
    changeCasinoVaultUnlocked(auction.guild_id,commission,'black_market_commission',auction.seller_id,`黑市拍賣 #${auction.id} 手續費`);
    db.prepare("UPDATE black_market_auctions SET status='completed',winner_id=?,final_price=?,settled_at=? WHERE id=? AND status='active'")
      .run(winner.bidder_id,winner.amount,now,auction.id);
    db.exec('COMMIT');
    return {...auction,status:'completed',winnerId:winner.bidder_id,finalPrice:winner.amount,sellerProceeds,commission,refundCount:bids.length-1};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function processBlackMarketAuctions(now=Date.now()) {
  const auctions=db.prepare("SELECT id FROM black_market_auctions WHERE status='active' AND ends_at<=? ORDER BY ends_at,id").all(now);
  return auctions.map(row=>settleBlackMarketAuction(row.id,now)).filter(Boolean);
}
const LEGACY_SECONDHAND_MARKET_RETIRE_MIGRATION='2026-09-03-retire-secondhand-market';
function retireLegacySecondhandMarketOnce() {
  if(db.prepare('SELECT 1 FROM system_migrations WHERE migration_id=?').get(LEGACY_SECONDHAND_MARKET_RETIRE_MIGRATION)) return null;
  db.exec('BEGIN IMMEDIATE');
  try {
    const listings=db.prepare("SELECT * FROM asset_market_listings WHERE status='active'").all();
    for(const listing of listings) {
      addAssetQuantity(listing.guild_id,listing.seller_id,listing.asset_id,listing.quantity);
      if(listing.buff_id) db.prepare('INSERT OR REPLACE INTO asset_bonuses(guild_id,user_id,asset_id,buff_id) VALUES(?,?,?,?)')
        .run(listing.guild_id,listing.seller_id,listing.asset_id,listing.buff_id);
    }
    db.prepare("UPDATE asset_market_listings SET status='retired',completed_at=CURRENT_TIMESTAMP WHERE status='active'").run();
    db.prepare('INSERT INTO system_migrations(migration_id,details_json) VALUES(?,?)')
      .run(LEGACY_SECONDHAND_MARKET_RETIRE_MIGRATION,JSON.stringify({returnedListings:listings.length}));
    db.exec('COMMIT');
    if(listings.length) console.log(`SECONDHAND_MARKET_RETIRED returned=${listings.length}`);
    return {returnedListings:listings.length};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
retireLegacySecondhandMarketOnce();
const taipeiDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const calendarDayDiff=(from,to)=>Math.max(0,Math.floor((Date.parse(`${to}T00:00:00Z`)-Date.parse(`${from}T00:00:00Z`))/86400000));
function refreshPetMood(g,u,petId) {
  const row=db.prepare('SELECT happiness,mood_day FROM player_pets WHERE guild_id=? AND user_id=? AND pet_id=?').get(g,u,petId);
  if(!row) return null;
  const today=taipeiDay(),days=calendarDayDiff(row.mood_day,today);
  if(!days) return row;
  const pet=petCatalog[petId];
  const housingReduction=Object.entries(petItemCatalog).reduce((total,[itemId,item])=>{
    if(!item.permanent||!item.moodDecayReduction||!petItemCompatible(item,pet)) return total;
    const owned=db.prepare('SELECT quantity FROM pet_inventory WHERE guild_id=? AND user_id=? AND item_id=?').get(g,u,itemId)?.quantity||0;
    return owned>0?total+item.moodDecayReduction:total;
  },0);
  const dailyDecay=Math.max(0,Math.round(10*(pet?.hungerMultiplier||1))-housingReduction);
  const happiness=Math.max(0,row.happiness-days*dailyDecay);
  db.prepare('UPDATE player_pets SET happiness=?,mood_day=? WHERE guild_id=? AND user_id=? AND pet_id=?').run(happiness,today,g,u,petId);
  return {happiness,mood_day:today};
}
function ownedPets(g,u) {
  return db.prepare('SELECT pet_id,nickname,happiness,mood_day,acquired_at FROM player_pets WHERE guild_id=? AND user_id=? ORDER BY acquired_at').all(g,u)
    .map(row=>({petId:row.pet_id,nickname:row.nickname,acquiredAt:row.acquired_at,...refreshPetMood(g,u,row.pet_id)}));
}
function activePet(g,u) {
  const activeId=db.prepare('SELECT active_pet_id FROM pet_profiles WHERE guild_id=? AND user_id=?').get(g,u)?.active_pet_id;
  if(!activeId||!petCatalog[activeId]) return null;
  const mood=refreshPetMood(g,u,activeId);
  const nickname=db.prepare('SELECT nickname FROM player_pets WHERE guild_id=? AND user_id=? AND pet_id=?').get(g,u,activeId)?.nickname||null;
  return mood?{petId:activeId,pet:petCatalog[activeId],nickname,happiness:mood.happiness}:null;
}
const petDisplayName=(petId,nickname=null)=>{
  const breed=petCatalog[petId].name.split('｜')[0];
  return nickname?`${breed}｜${nickname}`:petCatalog[petId].name;
};
function petBonus(g,u,type) {
  const active=activePet(g,u);
  if(!active||active.happiness<20) return 0;
  const value=active.pet.bonuses?.[type]??(active.pet.bonusType===type?active.pet.bonusValue:0);
  return value*(active.happiness/100);
}
function teamPetHeistBonus(heist) {
  return Math.min(10,heist.members.reduce((sum,memberId)=>sum+petBonus(heist.guildId,memberId,'heist'),0));
}
function petMoodBar(value) {
  const bars=Math.max(0,Math.min(10,Math.round(value/10)));
  return `${'🟩'.repeat(bars)}${'⬛'.repeat(10-bars)} **${value}/100**`;
}
function careerWeekKey() {
  const localDate=new Date(`${taipeiDay()}T00:00:00Z`);
  localDate.setUTCDate(localDate.getUTCDate()-localDate.getUTCDay());
  return localDate.toISOString().slice(0,10);
}
function careerRotationIndex(value,length) {
  let hash=0;
  for(const character of value) hash=(Math.imul(hash,31)+character.codePointAt(0))>>>0;
  return length?hash%length:0;
}
function syncCareerContracts(g,u) {
  const dailyKey=taipeiDay(),weeklyKey=careerWeekKey();
  const dailyIds=Object.entries(careerContractCatalog).filter(([,item])=>item.cycle==='daily').map(([id])=>id);
  const weeklyIds=Object.entries(careerContractCatalog).filter(([,item])=>item.cycle==='weekly').map(([id])=>id);
  const dailyStart=careerRotationIndex(`daily:${dailyKey}`,dailyIds.length);
  const dailySlots=['daily_1','daily_2','daily_3'];
  dailySlots.forEach((slot,index)=>db.prepare(`INSERT OR IGNORE INTO casino_career_contracts(guild_id,user_id,slot,cycle_key,contract_id)
    VALUES(?,?,?,?,?)`).run(g,u,slot,dailyKey,dailyIds[(dailyStart+index)%dailyIds.length]));
  const weeklyId=weeklyIds[careerRotationIndex(`weekly:${weeklyKey}`,weeklyIds.length)];
  db.prepare(`INSERT OR IGNORE INTO casino_career_contracts(guild_id,user_id,slot,cycle_key,contract_id)
    VALUES(?,?,?,?,?)`).run(g,u,'weekly_1',weeklyKey,weeklyId);
  const dailyRows=db.prepare(`SELECT * FROM casino_career_contracts WHERE guild_id=? AND user_id=? AND cycle_key=?
    AND slot IN ('daily_1','daily_2','daily_3') ORDER BY slot`).all(g,u,dailyKey);
  const weeklyRow=db.prepare(`SELECT * FROM casino_career_contracts WHERE guild_id=? AND user_id=? AND cycle_key=?
    AND slot='weekly_1'`).get(g,u,weeklyKey);
  return [...dailyRows,...(weeklyRow?[weeklyRow]:[])];
}
function careerProfile(g,u) {
  db.prepare('INSERT OR IGNORE INTO casino_career_profiles(guild_id,user_id) VALUES(?,?)').run(g,u);
  return db.prepare('SELECT * FROM casino_career_profiles WHERE guild_id=? AND user_id=?').get(g,u);
}
function careerDistrictRows(g,u) {
  const stored=new Map(db.prepare('SELECT district_id,reputation,contracts_completed FROM casino_district_reputation WHERE guild_id=? AND user_id=?').all(g,u).map(row=>[row.district_id,row]));
  return Object.entries(careerDistricts).map(([districtId,district])=>({districtId,district,reputation:stored.get(districtId)?.reputation||0,contractsCompleted:stored.get(districtId)?.contracts_completed||0}));
}
function careerReputationLevel(reputation) {
  const base=CAREER_REPUTATION_LEVELS.filter(threshold=>reputation>=threshold).length;
  return reputation<CAREER_REPUTATION_LEVELS.at(-1)?base:base+Math.floor((reputation-CAREER_REPUTATION_LEVELS.at(-1))/1000);
}
function careerAssignment(g,u,slot) {
  const row=syncCareerContracts(g,u).find(item=>item.slot===slot);
  if(!row||!careerContractCatalog[row.contract_id]) throw new Error('這份合約已經過期，請返回合約中心重新選擇');
  return row;
}
function careerAssetChoices(g,u,contract) {
  return assetsOf(g,u).map(row=>({row,asset:assetCatalog[row.asset_id]}))
    .filter(entry=>entry.asset&&contract.assetCategories.includes(entry.asset.category))
    .sort((a,b)=>(b.asset.price||0)-(a.asset.price||0))
    .slice(0,24);
}
function careerAssetBonus(g,u,row,contract) {
  if(!row.selected_asset_id) return 0;
  const asset=assetCatalog[row.selected_asset_id];
  if(!asset||assetQuantity(g,u,row.selected_asset_id)<1||!contract.assetCategories.includes(asset.category)) return 0;
  return Math.min(15,Math.max(3,Math.floor(Math.log10(Math.max(10,asset.price||10))*2)));
}
function careerPetSupport(g,u) {
  const active=activePet(g,u);
  if(!active||active.happiness<20) return {active,bonus:0};
  return {active,bonus:Math.min(5,1+Math.floor(active.happiness/25))};
}
function careerSuccessProfile(g,u,row) {
  const contract=careerContractCatalog[row.contract_id],districtRow=careerDistrictRows(g,u).find(item=>item.districtId===contract.district);
  const assetBonus=careerAssetBonus(g,u,row,contract),petSupport=careerPetSupport(g,u),reputationBonus=Math.min(10,Math.floor((districtRow?.reputation||0)/100));
  const chance=Math.max(10,Math.min(95,contract.baseSuccess+assetBonus+petSupport.bonus+reputationBonus));
  return {chance,assetBonus,petBonus:petSupport.bonus,activePet:petSupport.active,reputationBonus,districtReputation:districtRow?.reputation||0};
}
function selectCareerAsset(g,u,slot,assetId) {
  const row=careerAssignment(g,u,slot),contract=careerContractCatalog[row.contract_id];
  if(row.status==='completed') throw new Error('這份合約已經結算，無法更換配置');
  if(assetId!=='standard') {
    const asset=assetCatalog[assetId];
    if(!asset||assetQuantity(g,u,assetId)<1) throw new Error('你已不再持有這項資產');
    if(!contract.assetCategories.includes(asset.category)) throw new Error('這項資產不適用於目前合約');
  }
  db.prepare(`UPDATE casino_career_contracts SET selected_asset_id=?,accepted_at=COALESCE(accepted_at,CURRENT_TIMESTAMP)
    WHERE guild_id=? AND user_id=? AND slot=? AND cycle_key=?`).run(assetId==='standard'?null:assetId,g,u,row.slot,row.cycle_key);
  return careerAssignment(g,u,slot);
}
function completeCareerContract(g,u,slot) {
  const row=careerAssignment(g,u,slot),contract=careerContractCatalog[row.contract_id];
  if(row.status==='completed') throw new Error('這份合約已經完成，請等待下一次輪替');
  if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前無法執行賭城生涯合約');
  if(row.selected_asset_id&&(!assetCatalog[row.selected_asset_id]||assetQuantity(g,u,row.selected_asset_id)<1)) throw new Error('配置的資產已不在你的收藏中，請重新選擇');
  const successProfile=careerSuccessProfile(g,u,row),success=Math.random()*100<successProfile.chance;
  const reward=success?Math.floor(contract.reward*(0.9+Math.random()*0.21)):0;
  const reputation=success?contract.reputation:Math.max(2,Math.floor(contract.reputation*0.15));
  if(!Number.isSafeInteger(reward)||!Number.isSafeInteger(contract.fee)) throw new Error('合約金額計算異常，行動已取消');
  db.exec('BEGIN IMMEDIATE');
  try {
    const locked=db.prepare('SELECT status FROM casino_career_contracts WHERE guild_id=? AND user_id=? AND slot=? AND cycle_key=?').get(g,u,row.slot,row.cycle_key);
    if(!locked||locked.status!=='pending') throw new Error('這份合約已被結算，請重新整理');
    if(ensureWallet(g,u)<contract.fee) throw new Error(`合約保證金不足，需要 ${fmt(contract.fee)}`);
    const beforeStamina=stamina(g,u),staminaAfter=consumeStamina(g,u,contract.stamina),chargedStamina=beforeStamina-staminaAfter;
    changeBalanceUnlocked(g,u,-contract.fee,'career_contract_fee',u,`${contract.name}｜合約保證金`);
    if(success&&reward>0) changeBalanceUnlocked(g,u,reward,'career_contract_reward',u,`${contract.name}｜合約報酬`);
    const updated=db.prepare(`UPDATE casino_career_contracts SET status='completed',outcome=?,reward=?,reputation_awarded=?,completed_at=CURRENT_TIMESTAMP
      WHERE guild_id=? AND user_id=? AND slot=? AND cycle_key=? AND status='pending'`).run(success?'success':'failed',reward,reputation,g,u,row.slot,row.cycle_key);
    if(Number(updated.changes)!==1) throw new Error('合約狀態已改變，交易已取消');
    db.prepare(`INSERT INTO casino_career_profiles(guild_id,user_id,total_reputation,contracts_completed,successful_contracts)
      VALUES(?,?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET
      total_reputation=total_reputation+excluded.total_reputation,
      contracts_completed=contracts_completed+1,
      successful_contracts=successful_contracts+excluded.successful_contracts,
      updated_at=CURRENT_TIMESTAMP`).run(g,u,reputation,1,success?1:0);
    db.prepare(`INSERT INTO casino_district_reputation(guild_id,user_id,district_id,reputation,contracts_completed)
      VALUES(?,?,?,?,1) ON CONFLICT(guild_id,user_id,district_id) DO UPDATE SET
      reputation=reputation+excluded.reputation,
      contracts_completed=contracts_completed+1,
      updated_at=CURRENT_TIMESTAMP`).run(g,u,contract.district,reputation);
    db.exec('COMMIT');
    return {success,reward,reputation,fee:contract.fee,chargedStamina,chance:successProfile.chance,contract,balance:balance(g,u)};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function careerContractLabel(row) {
  const contract=careerContractCatalog[row.contract_id],district=careerDistricts[contract.district];
  const status=row.status==='completed'?(row.outcome==='success'?'✅':'❌'):'📋';
  return `${status} ${contract.emoji} ${contract.name}｜${district.emoji} ${district.name}`;
}
function careerHomeEmbed(g,u,notice='') {
  const assignments=syncCareerContracts(g,u),profile=careerProfile(g,u),districts=careerDistrictRows(g,u);
  const daily=assignments.filter(row=>row.slot.startsWith('daily_')),weekly=assignments.find(row=>row.slot==='weekly_1');
  const contractLine=row=>{
    const contract=careerContractCatalog[row.contract_id],state=row.status==='completed'?(row.outcome==='success'?`✅ 成功｜+${fmt(row.reward)} 金幣｜+${row.reputation_awarded} 聲望`:`❌ 失敗｜+${row.reputation_awarded} 聲望`):`保證金 ${fmt(contract.fee)}｜報酬約 ${fmt(contract.reward)}｜${contract.stamina} 體力`;
    return `**${careerContractLabel(row)}**\n${state}`;
  };
  const districtLines=districts.map(({district,reputation,contractsCompleted})=>`${district.emoji} **${district.name} Lv.${careerReputationLevel(reputation)}**｜${fmt(reputation)} 聲望｜${contractsCompleted} 份`).join('\n');
  return new EmbedBuilder().setColor(0xC28BFF).setTitle('🌆 賭城生涯｜合約中心')
    .setDescription(`${notice?`${notice}\n\n`:''}每天輪替 **3 份城市合約**，每週另有 **1 份大型合約**。選擇合約後可配置自己持有的資產；同行寵物與區域聲望也會提升成功率。\n\n**今日合約**\n${daily.map(contractLine).join('\n\n')}\n\n**本週大型合約**\n${contractLine(weekly)}`)
    .addFields(
      {name:'🏙️ 區域聲望',value:districtLines,inline:false},
      {name:'📈 生涯紀錄',value:`總聲望：**${fmt(profile.total_reputation)}**\n完成：**${profile.contracts_completed}**｜成功：**${profile.successful_contracts}**`,inline:true},
      {name:'💰 目前資源',value:`金庫：**${fmt(balance(g,u))}**\n體力：**${stamina(g,u)}/${staminaMax(g,u)}**`,inline:true}
    ).setFooter({text:'每日於台北時間 00:00 輪替；每週日 00:00 更換大型合約｜保證金不論成敗都會銷毀'});
}
function careerContractMenu(g,u,selectedSlot=null) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`career_contract:${u}`).setPlaceholder('選擇今日或本週合約').addOptions(
    syncCareerContracts(g,u).map(row=>({label:careerContractLabel(row).slice(0,100),description:(row.status==='completed'?'本期已結算':'查看條件、配置資產並執行').slice(0,100),value:row.slot,default:row.slot===selectedSlot}))
  ));
}
function careerHomeComponents(g,u) {
  return [careerContractMenu(g,u),new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`career_home:${u}`).setLabel('重新整理').setEmoji('🔄').setStyle(ButtonStyle.Secondary))];
}
function careerDetailEmbed(g,u,slot,notice='') {
  const row=careerAssignment(g,u,slot),contract=careerContractCatalog[row.contract_id],district=careerDistricts[contract.district],success=careerSuccessProfile(g,u,row);
  const asset=row.selected_asset_id?assetCatalog[row.selected_asset_id]:null,pet=success.activePet;
  const state=row.status==='completed'?(row.outcome==='success'?`✅ 已成功完成｜獲得 ${fmt(row.reward)} 金幣與 ${row.reputation_awarded} 聲望`:`❌ 行動失敗｜獲得 ${row.reputation_awarded} 安慰聲望`):'🟢 可執行';
  return new EmbedBuilder().setColor(contract.cycle==='weekly'?0xF5B942:0x7C4DFF).setTitle(`${contract.emoji} ${contract.name}`)
    .setDescription(`${notice?`${notice}\n\n`:''}${contract.description}\n\n**任務狀態：${state}**`)
    .addFields(
      {name:'📍 行動區域',value:`${district.emoji} ${district.name}\n${district.description}`,inline:true},
      {name:'💼 成本與獎勵',value:`保證金：${fmt(contract.fee)}\n體力：${contract.stamina}\n預估報酬：${fmt(contract.reward)}\n成功聲望：+${contract.reputation}`,inline:true},
      {name:'🚘 配置資產',value:asset?`${asset.name}\n${asset.category}｜成功率 +${success.assetBonus}%`:'賭場標準裝備｜無額外加成',inline:false},
      {name:'🐾 同行支援',value:pet?`${petDisplayName(pet.petId,pet.nickname)}｜心情 ${pet.happiness}/100｜成功率 +${success.petBonus}%`:'沒有可支援的同行寵物',inline:true},
      {name:'⭐ 區域經驗',value:`${fmt(success.districtReputation)} 聲望｜成功率 +${success.reputationBonus}%`,inline:true},
      {name:'🎯 最終成功率',value:`**${success.chance}%**（基礎 ${contract.baseSuccess}%）`,inline:true},
      {name:'✅ 可用資產類型',value:contract.assetCategories.join('、'),inline:false}
    ).setFooter({text:'保證金會直接銷毀；失敗仍可獲得少量區域聲望，但本期合約不能重試'});
}
function careerDetailComponents(g,u,slot) {
  const row=careerAssignment(g,u,slot),contract=careerContractCatalog[row.contract_id],choices=careerAssetChoices(g,u,contract);
  const assetOptions=[{label:'賭場標準裝備',description:'不使用私人資產，沒有額外成功率加成',value:'standard',emoji:'🎒',default:!row.selected_asset_id},...choices.map(({row:owned,asset})=>({label:asset.name.slice(0,100),description:`${asset.category}｜持有 ${owned.quantity}｜成功率加成依價值計算`.slice(0,100),value:owned.asset_id,default:owned.asset_id===row.selected_asset_id}))];
  return [
    careerContractMenu(g,u,slot),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`career_asset:${u}:${slot}`).setPlaceholder('配置本次合約使用的資產').setDisabled(row.status==='completed').addOptions(assetOptions)),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`career_execute:${u}:${slot}`).setLabel(row.status==='completed'?'本期已結算':'確認配置並執行').setEmoji('🎯').setStyle(ButtonStyle.Primary).setDisabled(row.status==='completed'),
      new ButtonBuilder().setCustomId(`career_home:${u}`).setLabel('返回合約中心').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
    )
  ];
}
function petMediaPayload(embed,petId) {
  const pet=petCatalog[petId];
  if(!pet?.image) return {embeds:[embed]};
  const path=assetPath(pet.image);
  if(!existsSync(path)) return {embeds:[embed]};
  const name=`pet_${petId}${extname(path)}`;
  embed.setImage(`attachment://${name}`);
  return {embeds:[embed],files:[new AttachmentBuilder(path,{name})]};
}
function petItemMediaPayload(embed,itemId) {
  const item=petItemCatalog[itemId];
  if(!item?.image) return {embeds:[embed]};
  const path=assetPath(item.image);
  if(!existsSync(path)) return {embeds:[embed]};
  const name=`pet_item_${itemId}${extname(path)}`;
  embed.setImage(`attachment://${name}`);
  return {embeds:[embed],files:[new AttachmentBuilder(path,{name})]};
}
function buyPetShopProduct(g,u,kind,id,quantity=1) {
  const product=kind==='pet'?petCatalog[id]:petItemCatalog[id];
  if(!product) throw new Error('找不到這項寵物店商品');
  quantity=kind==='pet'?1:Number(quantity);
  if(kind==='item'&&product.permanent) quantity=1;
  if(!Number.isInteger(quantity)||quantity<1||quantity>99) throw new Error('購買數量必須是 1～99 的整數');
  const total=product.price*quantity;
  db.exec('BEGIN IMMEDIATE');
  try {
    const current=ensureWallet(g,u);
    if(kind==='pet'&&db.prepare('SELECT 1 FROM player_pets WHERE guild_id=? AND user_id=? AND pet_id=?').get(g,u,id)) throw new Error('你已經擁有這隻寵物');
    if(kind==='item'&&product.permanent&&(db.prepare('SELECT quantity FROM pet_inventory WHERE guild_id=? AND user_id=? AND item_id=?').get(g,u,id)?.quantity||0)>0) throw new Error('你已經擁有這項永久寵物資產');
    if(current<total) throw new Error(`金幣不足，需要 ${fmt(total)}`);
    const next=current-total;
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,g,u);
    if(kind==='pet') {
      db.prepare('INSERT INTO player_pets(guild_id,user_id,pet_id,happiness,mood_day) VALUES(?,?,?,?,?)').run(g,u,id,70,taipeiDay());
      db.prepare('INSERT INTO pet_profiles(guild_id,user_id,active_pet_id) VALUES(?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET active_pet_id=COALESCE(pet_profiles.active_pet_id,excluded.active_pet_id),updated_at=CURRENT_TIMESTAMP').run(g,u,id);
    } else {
      db.prepare('INSERT INTO pet_inventory(guild_id,user_id,item_id,quantity) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity').run(g,u,id,quantity);
    }
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,u,-total,next,'pet_shop',u,`購買 ${product.name} ×${quantity}｜金幣直接銷毀`);
    db.exec('COMMIT');
    return {balance:next,product,quantity,total};
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
const petItemTargetLabel=item=>item.targetLabel||(item.birdOnly?'鳥類專用':'');
const petItemEffectLabel=item=>item.permanent?`永久資產｜每日心情消耗 -${item.moodDecayReduction}`:`心情 +${item.mood}`;
function petItemCompatible(item,pet) {
  if(item.birdOnly) return pet.petType==='bird';
  if(item.allowedPetTypes) return item.allowedPetTypes.includes(pet.petType);
  return true;
}
function usePetItem(g,u,itemId) {
  const item=petItemCatalog[itemId],active=activePet(g,u);
  if(!item) throw new Error('找不到這項寵物用品');
  if(item.permanent) throw new Error(`${item.name} 是永久資產，擁有後會自動生效，不需要手動使用`);
  if(!active) throw new Error('請先購買寵物並設定陪伴夥伴');
  if(!petItemCompatible(item,active.pet)) throw new Error(`${item.name} 是${petItemTargetLabel(item)}，請先切換適用的同行寵物`);
  const quantity=db.prepare('SELECT quantity FROM pet_inventory WHERE guild_id=? AND user_id=? AND item_id=?').get(g,u,itemId)?.quantity||0;
  if(quantity<1) throw new Error(`你沒有 ${item.name}，請先到寵物店購買`);
  const happiness=Math.min(100,active.happiness+item.mood);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE pet_inventory SET quantity=quantity-1 WHERE guild_id=? AND user_id=? AND item_id=?').run(g,u,itemId);
    db.prepare('UPDATE player_pets SET happiness=?,mood_day=? WHERE guild_id=? AND user_id=? AND pet_id=?').run(happiness,taipeiDay(),g,u,active.petId);
    db.exec('COMMIT');
  } catch(e) { db.exec('ROLLBACK'); throw e; }
  return {...active,happiness,item};
}
function luckyWheelGrandPrizeInfo(now=new Date()) {
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const dayMs=Date.parse(`${day}T00:00:00Z`),epochMs=Date.parse(`${LUCKY_WHEEL_CYCLE_EPOCH}T00:00:00Z`),cycleMs=LUCKY_WHEEL_CYCLE_DAYS*24*60*60*1000;
  const cycle=Math.floor((dayMs-epochMs)/cycleMs),startMs=epochMs+cycle*cycleMs,endMs=startMs+cycleMs;
  const startsOn=new Date(startMs).toISOString().slice(0,10),endsOn=new Date(endMs).toISOString().slice(0,10);
  const index=((cycle%wheelGrandPrizeIds.length)+wheelGrandPrizeIds.length)%wheelGrandPrizeIds.length;
  const assetId=wheelGrandPrizeIds[index];
  return {cycle,index,startsOn,endsOn,endsAt:Date.parse(`${endsOn}T00:00:00+08:00`),assetId,asset:assetCatalog[assetId]};
}
function luckyWheelOutcome(random=Math.random) {
  const roll=Math.min(99.99999999999999,Math.max(0,Number(random())||0)*100);
  if(roll<LUCKY_WHEEL_JACKPOT_RATE) return {jackpot:true,reward:0,wheelResult:'car'};
  if(roll<10) return {jackpot:false,reward:50000,wheelResult:'diamond'};
  if(roll<16) return {jackpot:false,reward:20000,wheelResult:'diamond'};
  if(roll<28) return {jackpot:false,reward:10000,wheelResult:'gold'};
  if(roll<50) return {jackpot:false,reward:5000,wheelResult:'gold'};
  if(roll<LUCKY_WHEEL_TOTAL_WIN_RATE) return {jackpot:false,reward:2000,wheelResult:'gold'};
  return {jackpot:false,reward:0,wheelResult:'blank'};
}
function spinLuckyWheel(g,u,random=Math.random) {
  const today=taipeiDay();
  const grandPrize=luckyWheelGrandPrizeInfo(),outcome=luckyWheelOutcome(random);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR IGNORE INTO lucky_wheel_daily(guild_id,user_id,spin_day,spins) VALUES(?,?,?,0)').run(g,u,today);
    let row=db.prepare('SELECT spin_day,spins FROM lucky_wheel_daily WHERE guild_id=? AND user_id=?').get(g,u);
    if(row.spin_day!==today) {
      db.prepare('UPDATE lucky_wheel_daily SET spin_day=?,spins=0 WHERE guild_id=? AND user_id=?').run(today,g,u);
      row={spin_day:today,spins:0};
    }
    if(row.spins>=LUCKY_WHEEL_MAX_SPINS) throw new Error(`今日幸運輪盤已達 ${LUCKY_WHEEL_MAX_SPINS} 次上限，請於明日 00:00 後再來`);
    const used=row.spins+1;
    const cost=used>LUCKY_WHEEL_FREE_SPINS?LUCKY_WHEEL_PAID_SPIN_PRICE:0;
    if(cost) changeBalanceUnlocked(g,u,-cost,'lucky_wheel_spin',u,`幸運輪盤第 ${used} 次｜金幣直接銷毀`);
    let buffId=null,credited=0;
    if(outcome.jackpot) {
      addAssetQuantity(g,u,grandPrize.assetId,1);
      buffId=ensureAssetBuff(g,u,grandPrize.assetId);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
        .run(g,u,0,balance(g,u),'asset_prize',u,`幸運輪盤最大獎：${grandPrize.asset.name} x1`);
    } else if(outcome.reward) {
      const before=balance(g,u),after=changeBalanceUnlocked(g,u,outcome.reward,'payout',u,'幸運輪盤獎金');
      credited=after-before;
    }
    db.prepare('UPDATE lucky_wheel_daily SET spins=? WHERE guild_id=? AND user_id=?').run(used,g,u);
    db.exec('COMMIT');
    return {...outcome,grandPrize,buffId,credited,cost,used,freeRemaining:Math.max(0,LUCKY_WHEEL_FREE_SPINS-used),remaining:LUCKY_WHEEL_MAX_SPINS-used,balance:balance(g,u)};
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
const dailyBuffs=[
  {day:'週日',icon:'🎁',name:'雙倍每日獎勵',text:'每日獎勵增加為 1,000 金幣'},
  {day:'週一',icon:'🏦',name:'搶劫專家',text:'所有搶銀行成功率 +10%'},
  {day:'週二',icon:'💼',name:'工作狂熱',text:'合法工作收入 ×2'},
  {day:'週三',icon:'⚡',name:'精力充沛',text:'所有體力消耗減半'},
  {day:'週四',icon:'🎰',name:'幸運賭客',text:'賭場獲勝派彩 +20%'},
  {day:'週五',icon:'🛒',name:'商城日',text:'商城商品全面八折'},
  {day:'週六',icon:'🀄',name:'麻將之神',text:'麻將獲勝獎金 +50%'}
];
const profileTitles={
  legendary_prisoner:'🔒 傳奇囚犯',
  police:'👮 警察',
  elite_police:'🛡️ 菁英警察',
  riot_captain:'🚨 鎮暴隊長',
  canine_night:'🐕 犬類(可夜)',
  big_gg:'🍆 大GG',
  cute_bird:'🐣 萌禽',
  cute_dog:'🐶 萌犬',
  fierce_dog:'🐕 猛犬',
  fierce_bird:'🦅 猛禽',
  cat_returns:'🐈 貓的報恩',
  dog_returns:'🐕 犬的報恩',
  all_in_hero:'🔥 歐印勇者',
  transfer_mogul:'💸 地下匯兌王',
  mizi_hunter:'🕵️ 迷子獵人',
  extra_zero_god:'🔟 手滑之神',
  tower_top:'🧱 塔頂之人',
  casino_all_rounder:'🎰 全能賭徒',
  macau_sheriff:'🚓 澳門警長',
  sky_overlord:'✈️ 天空霸主',
  pet_godfather:'🐾 毛孩教父',
  comeback_king:'📈 逆風之王',
  shadow_thief:'🎭 無影怪盜',
  pomeranian_toy:'🐕‍🦺 博美指定玩具',
  hao_photographer:'📸 Hao 御用攝影師',
  jail_keeper:'🧹 小黑屋管家'
};
const returnTitleSkillNames={cat_returns:'借看一下',dog_returns:'再聞一下'};
function equippedTitleId(g,u) {
  return db.prepare('SELECT title FROM player_profiles WHERE guild_id=? AND user_id=?').get(g,u)?.title||'';
}
function luckyReturnsTitleId(g,u) {
  const id=equippedTitleId(g,u);
  return id==='cat_returns'||id==='dog_returns'?id:'';
}
function returnsCasinoMultiplier(g,u) {
  if(!luckyReturnsTitleId(g,u)) return 1;
  const roll=Math.random();
  if(roll<0.20) return 0.1;
  if(roll<0.45) return 0.5;
  if(roll<0.75) return 1;
  if(roll<0.95) return 2;
  return 10;
}
function claimAllInHeroDaily(g,u) {
  const today=taipeiDay();
  db.prepare(`INSERT OR IGNORE INTO casino_all_in_stats(guild_id,user_id,all_in_count)
    VALUES(?,?,0)`).run(g,u);
  return db.prepare(`UPDATE casino_all_in_stats
    SET hero_trigger_day=?
    WHERE guild_id=? AND user_id=?
      AND (hero_trigger_day IS NULL OR hero_trigger_day<>?)`).run(today,g,u,today).changes===1;
}
function titleLuckNotice(settlement) {
  let notice='';
  if(settlement.titleActive) {
    if(settlement.titleId==='all_in_hero') notice=`🔥 **傳奇稱號「歐印勇者」發動：歐印勝利派彩 ×${ALL_IN_HERO_PAYOUT_MULTIPLIER}！**`;
    else {
      const title=profileTitles[settlement.titleId],skill=returnTitleSkillNames[settlement.titleId];
      notice=settlement.titleSkillTriggered
        ? `${title.split(' ')[0]} **特殊技能「${skill}」發動！**\n第一次抽到 ×${settlement.titleInitialMultiplier}，重抽後本局派彩 **×${settlement.titleMultiplier}**`
        : `**${title}：本局派彩 ×${settlement.titleMultiplier}**`;
    }
  }
  if(settlement.rake>0) {
    const rakeNotice=`🏦 高額賭局獲利抽成 **${Math.round(settlement.rakeRate*100)}%**：**${fmt(settlement.rake)}** 已進入賭場寶庫`;
    notice=notice?`${notice}\n${rakeNotice}`:rakeNotice;
  }
  return notice?`\n\n${notice}`:'';
}
function playerTitle(g,u) {
  const id=equippedTitleId(g,u),name=profileTitles[id]||'尚未設定特殊稱號';
  if(id==='all_in_hero') return `${name}\n稀有度：傳奇｜每日第一次歐印獲勝時派彩 ×${ALL_IN_HERO_PAYOUT_MULTIPLIER}（台北時間 00:00 重置）`;
  return returnTitleSkillNames[id]?`${name}\n每次賭場獲勝隨機獲得 ×0.1～×10 派彩；3% 發動「${returnTitleSkillNames[id]}」重抽一次`:name;
}
const ALL_IN_HERO_TARGET=50;
const allInTitleNotificationsInFlight=new Set();
const CASINO_ANNOUNCEMENT_CHANNEL_KEYWORD='賭場公告';
const CASINO_ANNOUNCEMENT_CHANNEL_ID=String(process.env.CASINO_ANNOUNCEMENT_CHANNEL_ID||'').trim();
const CASINO_ALL_IN_PUSH_CHANNEL_KEYWORD='賭場推播';
const CASINO_ALL_IN_PUSH_CHANNEL_ID=String(process.env.CASINO_ALL_IN_PUSH_CHANNEL_ID||'').trim();
const allInBroadcastsInFlight=new Set();
function casinoAllInCount(g,u) {
  return db.prepare('SELECT all_in_count FROM casino_all_in_stats WHERE guild_id=? AND user_id=?').get(g,u)?.all_in_count||0;
}
function casinoAnnouncementChannelRank(name) {
  const normalized=String(name||'').trim();
  if(normalized===CASINO_ANNOUNCEMENT_CHANNEL_KEYWORD) return 0;
  if(normalized.endsWith(`｜${CASINO_ANNOUNCEMENT_CHANNEL_KEYWORD}`)||normalized.endsWith(`|${CASINO_ANNOUNCEMENT_CHANNEL_KEYWORD}`)) return 1;
  return normalized.includes(CASINO_ANNOUNCEMENT_CHANNEL_KEYWORD)?2:99;
}
function casinoAnnouncementTextChannels(channels) {
  return [...channels].filter(channel=>channel
    &&[ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(channel.type)
    &&typeof channel.send==='function'
    &&casinoAnnouncementChannelRank(channel.name)<99
  ).sort((left,right)=>casinoAnnouncementChannelRank(left.name)-casinoAnnouncementChannelRank(right.name)||left.position-right.position);
}
async function casinoAnnouncementChannel(guildId) {
  const guild=client.guilds.cache.get(guildId)||await client.guilds.fetch(guildId);
  if(CASINO_ANNOUNCEMENT_CHANNEL_ID) {
    const configured=await client.channels.fetch(CASINO_ANNOUNCEMENT_CHANNEL_ID).catch(()=>null);
    if(configured
      &&configured.guildId===guild.id
      &&[ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(configured.type)
      &&typeof configured.send==='function'
    ) return configured;
    console.warn(`賭場公告頻道設定無效 guild=${guild.id} channel=${CASINO_ANNOUNCEMENT_CHANNEL_ID}`);
  }
  let matches=casinoAnnouncementTextChannels(guild.channels.cache.values());
  if(matches.length) return matches[0];
  const fetched=await guild.channels.fetch();
  matches=casinoAnnouncementTextChannels([...fetched.values()].filter(Boolean));
  return matches[0]||null;
}
function casinoAllInPushChannelRank(name) {
  const normalized=String(name||'').trim();
  if(normalized===CASINO_ALL_IN_PUSH_CHANNEL_KEYWORD) return 0;
  if(normalized.endsWith(`｜${CASINO_ALL_IN_PUSH_CHANNEL_KEYWORD}`)||normalized.endsWith(`|${CASINO_ALL_IN_PUSH_CHANNEL_KEYWORD}`)) return 1;
  return normalized.includes(CASINO_ALL_IN_PUSH_CHANNEL_KEYWORD)?2:99;
}
function casinoAllInPushTextChannels(channels) {
  return [...channels].filter(channel=>channel
    &&[ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(channel.type)
    &&typeof channel.send==='function'
    &&casinoAllInPushChannelRank(channel.name)<99
  ).sort((left,right)=>casinoAllInPushChannelRank(left.name)-casinoAllInPushChannelRank(right.name)||left.position-right.position);
}
async function casinoAllInPushChannel(guildId) {
  const guild=client.guilds.cache.get(guildId)||await client.guilds.fetch(guildId);
  if(CASINO_ALL_IN_PUSH_CHANNEL_ID) {
    const configured=await client.channels.fetch(CASINO_ALL_IN_PUSH_CHANNEL_ID).catch(()=>null);
    if(configured
      &&configured.guildId===guild.id
      &&[ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(configured.type)
      &&typeof configured.send==='function'
    ) return configured;
    console.warn(`賭場推播頻道設定無效 guild=${guild.id} channel=${CASINO_ALL_IN_PUSH_CHANNEL_ID}`);
  }
  let matches=casinoAllInPushTextChannels(guild.channels.cache.values());
  if(matches.length) return matches[0];
  const fetched=await guild.channels.fetch();
  matches=casinoAllInPushTextChannels([...fetched.values()].filter(Boolean));
  return matches[0]||null;
}
async function announceCasinoAllInEvent(eventId) {
  if(allInBroadcastsInFlight.has(eventId)) return false;
  const event=db.prepare('SELECT * FROM casino_all_in_events WHERE id=? AND broadcasted_at IS NULL').get(eventId);
  if(!event) return false;
  allInBroadcastsInFlight.add(eventId);
  try {
    const channel=await casinoAllInPushChannel(event.guild_id);
    if(!channel) throw new Error(`找不到名稱包含「${CASINO_ALL_IN_PUSH_CHANNEL_KEYWORD}」的文字頻道`);
    const message=await channel.send({
      embeds:[new EmbedBuilder()
        .setColor(0xE53935)
        .setTitle('🔥 歐印警報！')
        .setDescription(`<@${event.user_id}> 在 **${event.game}** 選擇歐印，將當時持有的金幣全部押上！`)
        .addFields(
          {name:'💰 歐印金額',value:fmt(event.bet),inline:true},
          {name:'🎮 遊戲',value:event.game,inline:true},
          {name:'🔥 累積歐印',value:`${fmt(event.all_in_count)} 次`,inline:true}
        )
        .setFooter({text:'賭場推播自動警報｜本局結果請回原遊戲頻道查看'})
        .setTimestamp()],
      allowedMentions:{parse:[]}
    });
    if(channel.type===ChannelType.GuildAnnouncement) {
      try { await message.crosspost(); }
      catch(error) { console.error(`歐印警報交叉發布失敗 channel=${channel.id}: ${error.message}`); }
    }
    db.prepare(`UPDATE casino_all_in_events
      SET channel_id=?,message_id=?,broadcasted_at=?
      WHERE id=? AND broadcasted_at IS NULL`).run(channel.id,message.id,Date.now(),eventId);
    return true;
  } catch(error) {
    console.error(`歐印警報發布失敗 event=${eventId} guild=${event.guild_id}: ${error.message}`);
    return false;
  } finally {
    allInBroadcastsInFlight.delete(eventId);
  }
}
async function notifyPendingCasinoAllIns() {
  const rows=db.prepare(`SELECT id FROM casino_all_in_events
    WHERE broadcasted_at IS NULL ORDER BY id LIMIT 25`).all();
  for(const row of rows) await announceCasinoAllInEvent(row.id);
}
function recordCasinoAllIn(g,u,game,bet) {
  if(!Number.isSafeInteger(bet)||bet<1) throw new Error('歐印金額必須是正安全整數');
  db.prepare(`INSERT INTO casino_all_in_stats(guild_id,user_id,all_in_count)
    VALUES(?,?,1)
    ON CONFLICT(guild_id,user_id) DO UPDATE SET all_in_count=all_in_count+1`).run(g,u);
  const unlock=db.prepare(`UPDATE casino_all_in_stats
    SET unlocked_at=CURRENT_TIMESTAMP
    WHERE guild_id=? AND user_id=? AND all_in_count>=? AND unlocked_at IS NULL`).run(g,u,ALL_IN_HERO_TARGET);
  const count=casinoAllInCount(g,u),newlyUnlocked=unlock.changes===1;
  if(newlyUnlocked) {
    db.prepare('INSERT OR IGNORE INTO player_achievements(guild_id,user_id,achievement_id) VALUES(?,?,?)').run(g,u,'all_in_hero');
    queueMicrotask(()=>notifyAllInHeroUnlock(g,u).catch(error=>console.error(`歐印勇者解鎖私訊失敗 guild=${g} user=${u}: ${error.message}`)));
  }
  const inserted=db.prepare(`INSERT INTO casino_all_in_events(guild_id,user_id,game,bet,all_in_count)
    VALUES(?,?,?,?,?)`).run(g,u,String(game),bet,count);
  const eventId=Number(inserted.lastInsertRowid);
  queueMicrotask(()=>announceCasinoAllInEvent(eventId).catch(error=>console.error(`歐印警報排程失敗 event=${eventId}: ${error.message}`)));
  return {count,newlyUnlocked,game,eventId};
}
async function notifyAllInHeroUnlock(g,u) {
  const key=`${g}:${u}`;
  if(allInTitleNotificationsInFlight.has(key)) return;
  const row=db.prepare(`SELECT all_in_count,unlocked_at,dm_notified_at
    FROM casino_all_in_stats WHERE guild_id=? AND user_id=?`).get(g,u);
  if(!row?.unlocked_at||row.dm_notified_at!==null) return;
  allInTitleNotificationsInFlight.add(key);
  try {
    const user=await client.users.fetch(u);
    await user.send({
      embeds:[new EmbedBuilder()
        .setColor(0xFF6D00)
        .setTitle('🏆 傳奇稱號解鎖｜歐印勇者')
        .setDescription('你已在賭場遊戲完成 **50 次歐印**，正式獲得傳奇稱號 **🔥 歐印勇者**！')
        .addFields(
          {name:'🎰 解鎖進度',value:`${Math.min(row.all_in_count,ALL_IN_HERO_TARGET)}/${ALL_IN_HERO_TARGET}`,inline:true},
          {name:'🔥 稱號效果',value:`配戴期間，每天第一次在賭場遊戲使用歐印並獲勝時，派彩提升為 **${ALL_IN_HERO_PAYOUT_MULTIPLIER} 倍**。`,inline:false},
          {name:'🏷️ 配戴方式',value:'回到伺服器使用 `/玩家 稱號`，選擇 **🔥 歐印勇者｜傳奇**。',inline:false}
        )
        .setFooter({text:'每日最多發動一次，台北時間 00:00 重置；一般下注不受影響'})
        .setTimestamp()]
    });
    db.prepare('UPDATE casino_all_in_stats SET dm_notified_at=? WHERE guild_id=? AND user_id=? AND dm_notified_at IS NULL').run(Date.now(),g,u);
  } catch(error) {
    const errorCode=Number(error?.code||error?.rawError?.code||0);
    if(errorCode===50007) {
      db.prepare('UPDATE casino_all_in_stats SET dm_notified_at=-1 WHERE guild_id=? AND user_id=? AND dm_notified_at IS NULL').run(g,u);
      console.warn(`歐印勇者解鎖私訊無法送達（玩家關閉私訊） guild=${g} user=${u}`);
    } else {
      throw error;
    }
  } finally {
    allInTitleNotificationsInFlight.delete(key);
  }
}
async function notifyPendingAllInHeroUnlocks() {
  const rows=db.prepare(`SELECT guild_id,user_id FROM casino_all_in_stats
    WHERE unlocked_at IS NOT NULL AND dm_notified_at IS NULL
    ORDER BY unlocked_at LIMIT 25`).all();
  for(const row of rows) {
    try { await notifyAllInHeroUnlock(row.guild_id,row.user_id); }
    catch(error) { console.error(`待補發歐印勇者私訊失敗 guild=${row.guild_id} user=${row.user_id}: ${error.message}`); }
  }
}
function achievementProgressValue(g,u,metric) {
  return db.prepare('SELECT value FROM achievement_progress WHERE guild_id=? AND user_id=? AND metric=?').get(g,u,metric)?.value||0;
}
function incrementAchievementProgress(g,u,metric,amount=1) {
  if(!Number.isSafeInteger(amount)||amount<1) throw new Error('成就進度增量必須是正安全整數');
  db.prepare(`INSERT INTO achievement_progress(guild_id,user_id,metric,value)
    VALUES(?,?,?,?)
    ON CONFLICT(guild_id,user_id,metric) DO UPDATE SET
      value=value+excluded.value,updated_at=CURRENT_TIMESTAMP`).run(g,u,metric,amount);
  return achievementProgressValue(g,u,metric);
}
function markAchievementProgress(g,u,metric,value=1) {
  if(!Number.isSafeInteger(value)||value<0) throw new Error('成就進度必須是安全整數');
  db.prepare(`INSERT INTO achievement_progress(guild_id,user_id,metric,value)
    VALUES(?,?,?,?)
    ON CONFLICT(guild_id,user_id,metric) DO UPDATE SET
      value=MAX(value,excluded.value),updated_at=CURRENT_TIMESTAMP`).run(g,u,metric,value);
  return achievementProgressValue(g,u,metric);
}
function recordCasinoGameWin(g,u,game) {
  const gameId=String(game||'').trim().slice(0,64);
  if(!gameId) return 0;
  db.prepare(`INSERT INTO casino_game_wins(guild_id,user_id,game_id,wins)
    VALUES(?,?,?,1)
    ON CONFLICT(guild_id,user_id,game_id) DO UPDATE SET
      wins=wins+1,updated_at=CURRENT_TIMESTAMP`).run(g,u,gameId);
  return db.prepare('SELECT COUNT(*) count FROM casino_game_wins WHERE guild_id=? AND user_id=?').get(g,u).count||0;
}
const COMEBACK_EXCLUDED_INCOME_KINDS=new Set([
  'admin_adjust','player_transfer','transfer_mizi_recovery','loan','bank_withdraw',
  'asset_trade','market_sale','theft','wager_return','pvp_wager'
]);
function trackComebackProgress(g,u,current,next,delta,kind) {
  if(current<=1000||next<=1000) markAchievementProgress(g,u,'comebackEligible');
  if(delta<=0||next<1_000_000||COMEBACK_EXCLUDED_INCOME_KINDS.has(kind)) return;
  if(achievementProgressValue(g,u,'comebackEligible')>0) markAchievementProgress(g,u,'comebackReached');
}
const achievementDefinitions=[
  {id:'first_bet',name:'🐣 初試啼聲',description:'完成第 1 次下注',metric:'bets',target:1,titleReward:'cute_bird'},
  {id:'busy_pup',name:'🐶 勤勞萌犬',description:'完成 5 次有收入的工作',metric:'jobs',target:5,titleReward:'cute_dog'},
  {id:'winning_hound',name:'🐕 勝負獵犬',description:'累積 20 次獲勝紀錄',metric:'wins',target:20,titleReward:'fierce_dog'},
  {id:'asset_raptor',name:'🦅 資產猛禽',description:'持有資產原價總值達 500,000',metric:'assetValue',target:500000,titleReward:'fierce_bird'},
  {id:'veteran_gambler',name:'🎲 久經賭場',description:'累積完成 50 次下注',metric:'bets',target:50},
  {id:'vault_master',name:'💰 金庫達人',description:'金庫餘額達到 100,000',metric:'coins',target:100000},
  {id:'collector',name:'🏎️ 收藏家',description:'持有 10 件資產',metric:'assetCount',target:10},
  {id:'casino_legend',name:'👑 百勝傳奇',description:'累積 100 次獲勝紀錄',metric:'wins',target:100},
  {id:'all_in_hero',name:'🔥 歐印勇者',description:'在單人賭場遊戲完成 50 次歐印',metric:'allIns',target:ALL_IN_HERO_TARGET,titleReward:'all_in_hero',rarity:'傳奇'},
  {id:'transfer_tycoon',name:'💸 金流大亨',description:'玩家轉出本金累計達 100,000,000',metric:'transferAmount',target:100_000_000,titleReward:'transfer_mogul',rarity:'稀有'},
  {id:'mizi_nemesis',name:'🕵️ 迷子剋星',description:'成功追回迷子盜領的轉帳款項 5 次',metric:'miziRecoveries',target:5,titleReward:'mizi_hunter',rarity:'史詩'},
  {id:'too_many_zeroes',name:'🔟 零太多了',description:'觸發轉帳「多按一個 0」事件 3 次',metric:'extraZeroEvents',target:3,titleReward:'extra_zero_god',rarity:'史詩'},
  {id:'gravity_defier',name:'🧱 重力叛徒',description:'堆積木完整完成六次抽取 3 次',metric:'jengaCompletions',target:3,titleReward:'tower_top',rarity:'史詩'},
  {id:'casino_decathlon',name:'🎰 十項全能',description:'在 10 種不同賭場遊戲中各獲勝至少 1 次',metric:'uniqueGameWins',target:10,titleReward:'casino_all_rounder',rarity:'史詩'},
  {id:'justice_served',name:'🚓 正義執行',description:'擔任玩家警察並成功阻止團隊搶劫 10 次',metric:'policeStops',target:10,titleReward:'macau_sheriff',rarity:'史詩'},
  {
    id:'airline_mogul',name:'✈️ 航空巨擘',description:'持有 5 座不同機場並完成 100 趟航線',
    metric:'airlineFlights',target:100,titleReward:'sky_overlord',rarity:'傳奇',
    complete:stats=>stats.airportsOwned>=5&&stats.airlineFlights>=100,
    progressText:stats=>`機場 ${fmt(Math.min(stats.airportsOwned,5))}/5｜航線 ${fmt(Math.min(stats.airlineFlights,100))}/100`
  },
  {id:'best_partner',name:'🐾 最佳拍檔',description:'寵物幸福度至少 80 時贏得 20 場寵物競賽',metric:'happyPetRaceWins',target:20,titleReward:'pet_godfather',rarity:'史詩'},
  {id:'rise_again',name:'📈 東山再起',description:'金庫曾不高於 1,000，之後靠非轉帳、非管理員收入升至 1,000,000',metric:'comebackReached',target:1,titleReward:'comeback_king',rarity:'傳奇'},
  {id:'perfect_crime',name:'🎭 完美犯罪',description:'團隊搶劫在最終成功率不高於 25% 時成功',metric:'perfectHeists',target:1,titleReward:'shadow_thief',rarity:'傳奇'},
  {id:'pomeranian_target',name:'🐕‍🦺 博美指定玩具',description:'被警犬猛博美強制判定搶劫失敗 5 次',metric:'pomeranianVictim',target:5,titleReward:'pomeranian_toy',rarity:'隱藏',hidden:true},
  {id:'hao_camera',name:'📸 Hao 御用攝影師',description:'完成「幫 Hao 拍女僕寫真」工作 30 次',metric:'haoPhotos',target:30,titleReward:'hao_photographer',rarity:'隱藏',hidden:true},
  {id:'jail_housekeeper',name:'🧹 小黑屋管家',description:'幫迷子倒垃圾或打掃小黑屋合計 50 次',metric:'miziChores',target:50,titleReward:'jail_keeper',rarity:'隱藏',hidden:true}
];
function achievementStats(g,u) {
  const ledger=db.prepare(`SELECT
    COUNT(*) actions,
    SUM(CASE WHEN kind IN ('bet','duel_bet') THEN 1 ELSE 0 END) bets,
    SUM(CASE WHEN kind='payout' AND delta>0 THEN 1 ELSE 0 END) wins,
    SUM(CASE WHEN kind='job' AND delta>0 THEN 1 ELSE 0 END) jobs,
    SUM(CASE WHEN kind='job' AND reason='阻止團隊搶銀行' THEN 1 ELSE 0 END) police_stops,
    SUM(CASE WHEN kind='airline_revenue' AND delta>0 THEN 1 ELSE 0 END) airline_flights,
    SUM(CASE WHEN kind='job' AND reason='📸 幫 Hao 拍女僕寫真' THEN 1 ELSE 0 END) hao_photos,
    SUM(CASE WHEN kind='job' AND reason IN ('🗑️ 幫迷子倒垃圾','🧹 幫迷子打掃小黑屋') THEN 1 ELSE 0 END) mizi_chores
    FROM ledger WHERE guild_id=? AND user_id=?`).get(g,u);
  const transfers=db.prepare(`SELECT
    MIN(COALESCE(SUM(amount),0),100000000) transfer_amount,
    SUM(CASE WHEN status='recovered' THEN 1 ELSE 0 END) mizi_recoveries,
    SUM(CASE WHEN event='extra_zero' AND status='completed' THEN 1 ELSE 0 END) extra_zero_events
    FROM player_transfers WHERE guild_id=? AND sender_id=?`).get(g,u);
  const progress=Object.fromEntries(db.prepare('SELECT metric,value FROM achievement_progress WHERE guild_id=? AND user_id=?').all(g,u).map(row=>[row.metric,row.value]));
  const uniqueGameWins=db.prepare('SELECT COUNT(*) count FROM casino_game_wins WHERE guild_id=? AND user_id=?').get(g,u)?.count||0;
  const completedWebJenga=db.prepare("SELECT COUNT(*) count FROM web_jenga_games WHERE guild_id=? AND user_id=? AND status='settled' AND pulls>=6").get(g,u)?.count||0;
  const owned=assetsOf(g,u);
  return {
    actions:ledger.actions||0,bets:ledger.bets||0,wins:ledger.wins||0,jobs:ledger.jobs||0,allIns:casinoAllInCount(g,u),
    coins:balance(g,u),assetCount:owned.reduce((sum,row)=>sum+row.quantity,0),
    assetValue:owned.reduce((sum,row)=>sum+(assetCatalog[row.asset_id]?.price||0)*row.quantity,0),
    transferAmount:transfers.transfer_amount||0,miziRecoveries:transfers.mizi_recoveries||0,extraZeroEvents:transfers.extra_zero_events||0,
    jengaCompletions:completedWebJenga+(progress.jengaCompletions||0),uniqueGameWins,
    policeStops:ledger.police_stops||0,airlineFlights:ledger.airline_flights||0,
    airportsOwned:owned.filter(row=>row.quantity>0&&airportAssetIds.includes(row.asset_id)).length,
    happyPetRaceWins:progress.happyPetRaceWins||0,comebackReached:progress.comebackReached||0,
    perfectHeists:progress.perfectHeists||0,pomeranianVictim:progress.pomeranianVictim||0,
    haoPhotos:ledger.hao_photos||0,miziChores:ledger.mizi_chores||0
  };
}
function achievementComplete(achievement,stats) {
  return achievement.complete?achievement.complete(stats):(stats[achievement.metric]||0)>=achievement.target;
}
function syncAchievements(g,u) {
  const stats=achievementStats(g,u),newlyUnlocked=[];
  const existing=new Set(db.prepare('SELECT achievement_id FROM player_achievements WHERE guild_id=? AND user_id=?').all(g,u).map(row=>row.achievement_id));
  for(const achievement of achievementDefinitions) {
    if(existing.has(achievement.id)||!achievementComplete(achievement,stats)) continue;
    db.prepare('INSERT OR IGNORE INTO player_achievements(guild_id,user_id,achievement_id) VALUES(?,?,?)').run(g,u,achievement.id);
    existing.add(achievement.id); newlyUnlocked.push(achievement);
  }
  return {stats,unlocked:existing,newlyUnlocked};
}
function achievementTitleUnlocked(g,u,titleId) {
  if(titleId==='cat_returns'||titleId==='dog_returns') return true;
  const achievement=achievementDefinitions.find(item=>item.titleReward===titleId);
  if(!achievement) return false;
  syncAchievements(g,u);
  return !!db.prepare('SELECT 1 ok FROM player_achievements WHERE guild_id=? AND user_id=? AND achievement_id=?').get(g,u,achievement.id);
}
function achievementLines(g,u) {
  const {stats,unlocked}=syncAchievements(g,u);
  return achievementDefinitions.map(item=>{
    const current=Math.min(stats[item.metric]||0,item.target),done=unlocked.has(item.id);
    if(item.hidden&&!done) return '❔ **隱藏成就**\n達成特殊條件後才會揭曉';
    const reward=item.titleReward?`｜稱號：${profileTitles[item.titleReward]}`:'';
    const rarity=item.rarity?`｜稀有度：${item.rarity}`:'';
    const progress=item.progressText?item.progressText(stats):`${fmt(current)}/${fmt(item.target)}`;
    return `${done?'✅':'🔒'} **${item.name}**${rarity}${reward}\n${item.description}（${progress}）`;
  });
}
function achievementBadgeText(g,u) {
  const rows=db.prepare('SELECT achievement_id FROM player_achievements WHERE guild_id=? AND user_id=? ORDER BY unlocked_at DESC LIMIT 3').all(g,u);
  const names=rows.map(row=>achievementDefinitions.find(item=>item.id===row.achievement_id)?.name).filter(Boolean);
  return names.length?names.join('、'):'尚未解鎖';
}
function taipeiWeekday() {
  const label=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',weekday:'short'}).format(new Date());
  return {Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[label];
}
function todayBuff() { return dailyBuffs[taipeiWeekday()]; }
const weeklyHeistBonus=()=>taipeiWeekday()===1?10:0;
const heistCampaignMilestones=[
  {days:1,reward:2500},{days:3,reward:7500},{days:5,reward:20000}
];
function heistCampaignStatus(g,u) {
  const weekKey=careerWeekKey();
  const week=db.prepare('SELECT active_days,successful_days,milestone_mask FROM heist_campaign_weeks WHERE guild_id=? AND user_id=? AND week_key=?').get(g,u,weekKey)||{active_days:0,successful_days:0,milestone_mask:0};
  const today=db.prepare('SELECT mode,outcome FROM heist_campaign_days WHERE guild_id=? AND user_id=? AND day_key=?').get(g,u,taipeiDay())||null;
  return {weekKey,activeDays:Number(week.active_days)||0,successfulDays:Number(week.successful_days)||0,milestoneMask:Number(week.milestone_mask)||0,today};
}
function recordHeistCampaign(g,u,mode,outcome) {
  if(!['solo','team'].includes(mode)||!['success','failed'].includes(outcome)) throw new Error('搶劫委託資料無效');
  const dayKey=taipeiDay(),weekKey=careerWeekKey();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR IGNORE INTO heist_campaign_weeks(guild_id,user_id,week_key) VALUES(?,?,?)').run(g,u,weekKey);
    const inserted=db.prepare('INSERT OR IGNORE INTO heist_campaign_days(guild_id,user_id,day_key,week_key,mode,outcome) VALUES(?,?,?,?,?,?)').run(g,u,dayKey,weekKey,mode,outcome);
    const current=db.prepare('SELECT active_days,successful_days,milestone_mask FROM heist_campaign_weeks WHERE guild_id=? AND user_id=? AND week_key=?').get(g,u,weekKey);
    if(!inserted.changes) {
      const after=balance(g,u);
      db.exec('COMMIT');
      return {firstToday:false,reward:0,activeDays:Number(current.active_days)||0,successfulDays:Number(current.successful_days)||0,balanceAfter:after};
    }
    const activeDays=Number(current.active_days)+1,successfulDays=Number(current.successful_days)+(outcome==='success'?1:0);
    const milestone=heistCampaignMilestones.find(item=>item.days===activeDays)||null;
    const milestoneMask=Number(current.milestone_mask)||0;
    const nextMask=milestone?milestoneMask|(1<<heistCampaignMilestones.indexOf(milestone)):milestoneMask;
    db.prepare('UPDATE heist_campaign_weeks SET active_days=?,successful_days=?,milestone_mask=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND week_key=?').run(activeDays,successfulDays,nextMask,g,u,weekKey);
    const reward=milestone?.reward||0;
    const after=reward?changeBalanceUnlocked(g,u,reward,'heist_campaign_reward',u,'搶劫行動委託｜第 '+activeDays+' 個行動日'):balance(g,u);
    db.exec('COMMIT');
    return {firstToday:true,reward,activeDays,successfulDays,balanceAfter:after};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function heistCampaignResultText(result) {
  const base='\n\n🗂️ **週行動委託**：本週 '+Math.min(5,result.activeDays)+'/5 個行動日｜成功 '+result.successfulDays+' 次。';
  if(!result.firstToday) return base+'\n今天已完成委託，重複行動不會重複累積。';
  if(result.reward) return base+'\n🎁 第 '+result.activeDays+' 個行動日獎勵：**'+fmt(result.reward)+'** 已自動入帳。';
  return base+'\n再完成 '+Math.max(0,5-result.activeDays)+' 個不同日期的行動即可完成本週委託。';
}
function heistCampaignTeamText(rows) {
  return rows.map(row=>'<@'+row.memberId+'>｜'+Math.min(5,row.result.activeDays)+'/5 日'+(row.result.reward?'｜+'+fmt(row.result.reward):row.result.firstToday?'｜已記錄':'｜今日已記錄')).join('\n');
}
function heistCampaignEmbed(g,u) {
  const status=heistCampaignStatus(g,u);
  const milestones=heistCampaignMilestones.map(item=>(status.activeDays>=item.days?'✅':'⬜')+' 第 '+item.days+' 日｜'+fmt(item.reward)).join('\n');
  const today=status.today?'✅ 今日已以'+(status.today.mode==='team'?'團隊':'單人')+'搶劫'+(status.today.outcome==='success'?'成功':'完成')+'記錄':'⬜ 今日尚未完成搶劫行動';
  return new EmbedBuilder().setColor(0x4A148C).setTitle('🗂️ 搶劫每週行動委託').setDescription('每週任意 **5 天**首次完成單人或團隊搶劫都算一個行動日；**不必連續，失敗也會保留進度**。每個里程碑會自動入帳，不需額外點擊或支付費用。').addFields(
    {name:'本週進度',value:Math.min(5,status.activeDays)+'/5 個行動日｜成功 '+status.successfulDays+' 次',inline:true},
    {name:'今日狀態',value:today,inline:false},
    {name:'自動階段獎勵',value:milestones,inline:false}
  ).setFooter({text:'使用 /賺錢 工作:搶銀行 或 /團隊搶銀行 完成當日行動'});
}
function soloHeistBaseChance(guildId) {
  return db.prepare('SELECT base_chance FROM solo_heist_settings WHERE guild_id=?').get(guildId)?.base_chance??SOLO_HEIST_DEFAULT_BASE_CHANCE;
}
const weeklyWorkMultiplier=()=>taipeiWeekday()===2?2:1;
function heistHeat(g,u) {
  const row=db.prepare('SELECT heat,heat_day FROM heist_heat WHERE guild_id=? AND user_id=?').get(g,u);
  if(!row) return 0;
  const today=taipeiDay(),elapsed=calendarDayDiff(row.heat_day,today);
  const decay=Number.isFinite(elapsed)?elapsed:0;
  const current=Math.max(0,Math.min(HEIST_HEAT_MAX,Math.floor(Number(row.heat)||0)));
  if(!decay) return current;
  const next=Math.max(0,current-decay);
  db.prepare('UPDATE heist_heat SET heat=?,heat_day=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,today,g,u);
  return next;
}
function recordHeistHeat(g,u,outcome,lootChoice='safe') {
  const before=heistHeat(g,u),delta=outcome==='success'?(lootChoice==='push'?2:1):-1;
  const after=Math.max(0,Math.min(HEIST_HEAT_MAX,before+delta));
  db.prepare('INSERT INTO heist_heat(guild_id,user_id,heat,heat_day) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET heat=excluded.heat,heat_day=excluded.heat_day,updated_at=CURRENT_TIMESTAMP').run(g,u,after,taipeiDay());
  return {before,after,delta:after-before};
}
const heistHeatLootMultiplier=heat=>1+Math.max(0,Math.min(HEIST_HEAT_MAX,Number(heat)||0))*HEIST_HEAT_LOOT_BONUS;
const heistHeatSummary=heat=>`🔥 搶劫熱度 ${heat}/${HEIST_HEAT_MAX}｜成功率 -${heat*HEIST_HEAT_CHANCE_PENALTY}%｜普通戰利品 +${(heat*HEIST_HEAT_LOOT_BONUS*100).toFixed(0)}%`;
function teamHeistHeat(g,members) {
  if(!members.length) return 0;
  return Math.round(members.reduce((sum,memberId)=>sum+heistHeat(g,memberId),0)/members.length);
}
const heistHeatResultText=result=>`🔥 熱度 ${result.before} → ${result.after}${result.delta>0?`（+${result.delta}）`:result.delta<0?`（${result.delta}）`:'（不變）'}`;
const heistHeatTeamText=rows=>rows.map(row=>`<@${row.memberId}>｜${heistHeatResultText(row.result)}`).join('\n');
const weeklyCasinoMultiplier=()=>taipeiWeekday()===4?1.2:1;
const weeklyMahjongMultiplier=()=>taipeiWeekday()===6?1.5:1;
const heistBanks={
  mizi:{name:'🏦 迷子信用合作社',baseChance:12,reward:20000},
  hao:{name:'🏛️ Hao 商業銀行',baseChance:10,reward:35000},
  royal:{name:'👑 澳門皇家銀行',baseChance:9,reward:50000},
  spade:{name:'♠️ 黑桃中央銀行',baseChance:8,reward:80000},
  gold:{name:'🪙 黃金國際銀行',baseChance:7,reward:120000},
  harbor_union:{name:'⚓ 港灣聯合銀行',baseChance:11,reward:30000},
  metro:{name:'🏙️ 都會中央銀行',baseChance:9,reward:65000},
  crown:{name:'💠 皇冠國際銀行',baseChance:6,reward:150000},
  casino_vault:{name:'🎰 賭場中央寶庫（週日限定）',baseChance:2,reward:0,sundayOnly:true},
  central_museum:{name:'🏛️ 中央美術館',baseChance:7,reward:120000,museumTarget:true},
  diamond_exchange:{name:'💎 帝王國際鑽石交易所',baseChance:16,reward:5000000,prepFee:250000,minMembers:2,staminaCost:35,successCap:52,policePressure:9,jailMinutes:8,highStake:true,hotEligible:false,description:'夜間珠寶交割中心，保全以生物辨識與裝甲運鈔隊守護未切割鑽石。'},
  offshore_crypto_vault:{name:'🧊 離岸加密資產冷庫',baseChance:14,reward:12000000,prepFee:750000,minMembers:2,staminaCost:45,successCap:48,policePressure:10,jailMinutes:10,highStake:true,hotEligible:false,description:'斷網冷錢包與實體金鑰封存在離岸資料堡壘，撤離前必須突破多層電子封鎖。'},
  sovereign_gold_reserve:{name:'🏛️ 皇家主權黃金儲備庫',baseChance:12,reward:30000000,prepFee:2000000,minMembers:2,staminaCost:60,successCap:44,policePressure:12,jailMinutes:12,highStake:true,hotEligible:false,description:'國家級地下金庫存放戰略黃金，重裝特勤與防爆閘門會全面封鎖撤退路線。'},
  obsidian_clearing_house:{name:'🌑 黑曜地下清算中心',baseChance:10,reward:60000000,prepFee:5000000,minMembers:2,staminaCost:80,successCap:40,policePressure:14,jailMinutes:15,highStake:true,hotEligible:false,description:'地下金融網的最終清算節點，兩人即可嘗試挑戰，是目前最高風險的終局行動。'}
};
const heistMinimumMembers=bank=>bank?.minMembers||2;
const heistPreparationFee=bank=>bank?.prepFee??TEAM_HEIST_PREP_FEE;
const heistRobberStaminaCost=bank=>bank?.staminaCost||20;
const heistSuccessRateCap=(bank,normalCap)=>bank?.sundayOnly?CASINO_VAULT_MAX_SUCCESS_RATE:Math.min(normalCap,bank?.successCap??normalCap);
const heistIsHot=(bankId,daysFromToday=0)=>heistBanks[bankId]?.hotEligible!==false&&hotBankFor(daysFromToday).id===bankId;
function heistBasePool(g,bankId) {
  const bank=heistBanks[bankId];
  return bank?.sundayOnly?Math.floor(casinoVaultBalance(g)*CASINO_VAULT_LOOT_RATE):(bank?.reward||0);
}
function teamHeistRewardPerMember(memberCount) {
  return TEAM_HEIST_MEMBER_REWARD+Math.max(0,memberCount-1)*TEAM_HEIST_TEAMMATE_BONUS;
}
function teamHeistTotalPayout(lootPool,memberCount) {
  return Math.max(0,Math.floor(lootPool))+teamHeistRewardPerMember(memberCount)*memberCount;
}
const heistMaps={
  downtown:{name:'🌆 市中心金融區',chance:-2,rewardMultiplier:1.15,scene:'高樓與封鎖道路密集，警車能迅速抵達，但金庫現金更加充足。'},
  harbor:{name:'⚓ 港口貨運區',chance:4,rewardMultiplier:0.90,scene:'貨櫃與倉庫形成天然掩護，撤離容易，但可搬走的金幣較少。'},
  mountain:{name:'🏔️ 山區地下金庫',chance:-4,rewardMultiplier:1.30,scene:'偏遠山路拖慢警方增援，同時也讓劫匪撤離路線更加危險。'},
  suburb:{name:'🏘️ 郊區小鎮分行',chance:7,rewardMultiplier:0.80,scene:'警力薄弱、巷道單純，幾乎沒有重型封鎖；但小型分行能搬走的戰利品有限。'},
  metro_vault:{name:'🚇 地下捷運金庫',chance:1,rewardMultiplier:1.10,scene:'隊伍可沿維修隧道滲透並混入末班列車撤離，路線穩定但地下監控密集。'},
  offshore_island:{name:'🌉 離岸金融島',chance:-7,rewardMultiplier:1.50,scene:'跨海大橋是唯一陸路出口，警方極易封鎖退路；島上國際金庫則存放著驚人的財富。'}
};
const heistVaultContents={
  diamonds:{name:'💎 鑽石金庫',description:'金庫內堆滿高價鑽石與珠寶箱，搬運困難但黑市價值極高。',rewardMultiplier:1.35,scene:'vault_diamonds'},
  cash:{name:'💵 現鈔金庫',description:'大量現鈔已完成打包，撤離速度最快，收益也最穩定。',rewardMultiplier:1.00,scene:'vault_cash'},
  gold:{name:'🪙 黃金金庫',description:'保險櫃內存放大量金條，重量會拖慢撤離，但總價值可觀。',rewardMultiplier:1.20,scene:'vault_gold'},
  museum_art:{name:'🖼️ 美術品展藏庫',description:'展藏庫收藏名畫、雕塑與限量藝術品；隊伍必須在不損傷作品的情況下迅速打包撤離。',rewardMultiplier:1.15,museumOnly:true,scene:'museum_loot_art'},
  museum_antiques:{name:'🏺 骨董典藏庫',description:'典藏庫內存放骨董、古代文物與稀有工藝品，真偽鑑定與搬運難度都更高。',rewardMultiplier:1.30,museumOnly:true,scene:'museum_loot_antiques'},
  museum_underground_vault:{name:'🔐 美術館地下金庫',description:'地下最深處封存著鎮館秘寶、未公開藏品與高價寄存物；保全最嚴密，成功後的黑市收益也最高。',rewardMultiplier:1.55,museumOnly:true,scene:'museum_loot_gold'},
  hao_xinyi_deed:{name:'📜 HAO 信義區地契',description:'情報人員在賭場中央寶庫深處發現 HAO 位於信義區的稀有地契。只有成功撤離並完成結算，才能將地契變現為 8,888,888 金幣，由本次搶匪均分。',rewardMultiplier:1.00,fixedReward:8888888,casinoVaultOnly:true,scene:'vault_hao_xinyi_deed'}
};
const HAO_XINYI_DEED_CHANCE=0.02;
const randomHeistVaultId=(bankId,mapId)=>{
  if(bankId==='central_museum') {
    const museumLoot=['museum_art','museum_antiques','museum_underground_vault'];
    return museumLoot[Math.floor(Math.random()*museumLoot.length)];
  }
  if(bankId==='casino_vault'&&Math.random()<HAO_XINYI_DEED_CHANCE) return 'hao_xinyi_deed';
  const ids=Object.keys(heistVaultContents).filter(id=>!heistVaultContents[id].casinoVaultOnly&&!heistVaultContents[id].museumOnly);
  return ids[Math.floor(Math.random()*ids.length)];
};
const heistVaultRewardLabel=vault=>vault.fixedReward?`固定結算 ${vault.fixedReward.toLocaleString()} 金幣`:`收益 ×${vault.rewardMultiplier}`;
const heistWeapons={
  pistol:{name:'🔫 制式手槍',robber:1,police:1,assetId:'weapon_pistol',ammoId:'ammo_pistol',description:'火力 +1｜手槍通用子彈'},
  glock17:{name:'🔫 Glock 17',robber:2,police:2,assetId:'weapon_glock17',ammoId:'ammo_pistol',description:'雙方火力 +2｜手槍通用子彈'},
  sig_p226:{name:'🔫 SIG Sauer P226',robber:2,police:3,assetId:'weapon_sig_p226',ammoId:'ammo_pistol',description:'劫匪 +2／警方 +3｜手槍通用子彈'},
  hk_usp:{name:'🔫 H&K USP',robber:3,police:3,assetId:'weapon_hk_usp',ammoId:'ammo_pistol',description:'雙方火力 +3｜手槍通用子彈'},
  colt_1911:{name:'🔫 Colt 1911',robber:3,police:2,assetId:'weapon_colt_1911',ammoId:'ammo_pistol',description:'劫匪 +3／警方 +2｜手槍通用子彈'},
  fn_five_seven:{name:'🔫 FN Five-seveN',robber:3,police:3,assetId:'weapon_fn_five_seven',ammoId:'ammo_pistol',description:'雙方火力 +3｜手槍通用子彈'},
  desert_eagle_50ae:{name:'🦅 Desert Eagle .50 AE',robber:4,police:3,assetId:'weapon_desert_eagle_50ae',ammoId:'ammo_pistol',description:'劫匪 +4／警方 +3｜手槍通用子彈'},
  beretta_92fs:{name:'🔫 Beretta 92FS',robber:2,police:3,assetId:'weapon_beretta_92fs',ammoId:'ammo_pistol',description:'劫匪 +2／警方 +3｜手槍通用子彈'},
  cz75:{name:'🔫 CZ 75',robber:2,police:2,assetId:'weapon_cz75',ammoId:'ammo_pistol',description:'雙方火力 +2｜手槍通用子彈'},
  walther_p99:{name:'🔫 Walther P99',robber:2,police:3,assetId:'weapon_walther_p99',ammoId:'ammo_pistol',description:'劫匪 +2／警方 +3｜手槍通用子彈'},
  m9a3:{name:'🔫 M9A3',robber:3,police:3,assetId:'weapon_m9a3',ammoId:'ammo_pistol',description:'雙方火力 +3｜手槍通用子彈'},
  golden_desert_eagle_50ae:{name:'🏆 黃金 Desert Eagle .50 AE',robber:5,police:4,assetId:'weapon_golden_desert_eagle_50ae',ammoId:'ammo_pistol',description:'劫匪 +5／警方 +4｜手槍通用子彈'},
  golden_glock17:{name:'🏆 黃金 Glock 17',robber:3,police:3,assetId:'weapon_golden_glock17',ammoId:'ammo_pistol',description:'雙方火力 +3｜手槍通用子彈'},
  golden_sig_p226:{name:'🏆 黃金 SIG Sauer P226',robber:3,police:4,assetId:'weapon_golden_sig_p226',ammoId:'ammo_pistol',description:'劫匪 +3／警方 +4｜手槍通用子彈'},
  golden_hk_usp:{name:'🏆 黃金 H&K USP',robber:4,police:4,assetId:'weapon_golden_hk_usp',ammoId:'ammo_pistol',description:'雙方火力 +4｜手槍通用子彈'},
  golden_fn_five_seven:{name:'🏆 黃金 FN Five-seveN',robber:4,police:4,assetId:'weapon_golden_fn_five_seven',ammoId:'ammo_pistol',description:'雙方火力 +4｜手槍通用子彈'},
  golden_colt_1911:{name:'🏆 黃金 Colt 1911',robber:4,police:3,assetId:'weapon_golden_colt_1911',ammoId:'ammo_pistol',description:'劫匪 +4／警方 +3｜手槍通用子彈'},
  golden_beretta_92fs:{name:'🏆 黃金 Beretta 92FS',robber:3,police:4,assetId:'weapon_golden_beretta_92fs',ammoId:'ammo_pistol',description:'劫匪 +3／警方 +4｜手槍通用子彈'},
  golden_cz75:{name:'🏆 黃金 CZ 75',robber:3,police:3,assetId:'weapon_golden_cz75',ammoId:'ammo_pistol',description:'雙方火力 +3｜手槍通用子彈'},
  golden_walther_p99:{name:'🏆 黃金 Walther P99',robber:3,police:4,assetId:'weapon_golden_walther_p99',ammoId:'ammo_pistol',description:'劫匪 +3／警方 +4｜手槍通用子彈'},
  golden_p08_luger:{name:'🏆 黃金 P08 Luger',robber:4,police:4,assetId:'weapon_golden_p08_luger',ammoId:'ammo_pistol',description:'雙方火力 +4｜手槍通用子彈'},
  smg:{name:'⚡ 衝鋒槍',robber:3,police:2,assetId:'weapon_smg',ammoId:'ammo_pistol',description:'劫匪 +3／警方 +2｜手槍通用子彈'},
  shotgun:{name:'💥 霰彈槍',robber:2,police:3,assetId:'weapon_shotgun',ammoId:'ammo_shotgun',description:'劫匪 +2／警方 +3｜需專用彈藥'},
  rifle:{name:'🎯 突擊步槍',robber:4,police:4,assetId:'weapon_rifle',ammoId:'ammo_rifle',description:'雙方火力 +4｜需專用彈藥'},
  m4a1:{name:'🔫 M4A1',robber:4,police:4,assetId:'weapon_m4a1',ammoId:'ammo_rifle',description:'雙方火力 +4｜步槍通用子彈'},
  hk416:{name:'🔫 HK416',robber:4,police:5,assetId:'weapon_hk416',ammoId:'ammo_rifle',description:'劫匪 +4／警方 +5｜步槍通用子彈'},
  scar_l:{name:'🔫 SCAR-L',robber:5,police:4,assetId:'weapon_scar_l',ammoId:'ammo_rifle',description:'劫匪 +5／警方 +4｜步槍通用子彈'},
  ak47:{name:'🔫 AK-47',robber:5,police:3,assetId:'weapon_ak47',ammoId:'ammo_rifle',description:'劫匪 +5／警方 +3｜步槍通用子彈'},
  ak74m:{name:'🔫 AK-74M',robber:4,police:4,assetId:'weapon_ak74m',ammoId:'ammo_rifle',description:'雙方火力 +4｜步槍通用子彈'},
  ak12:{name:'🔫 AK-12',robber:5,police:5,assetId:'weapon_ak12',ammoId:'ammo_rifle',description:'雙方火力 +5｜步槍通用子彈'},
  fn_fal:{name:'🔫 FN FAL',robber:5,police:4,assetId:'weapon_fn_fal',ammoId:'ammo_rifle',description:'劫匪 +5／警方 +4｜步槍通用子彈'},
  g3a3:{name:'🔫 G3A3',robber:4,police:5,assetId:'weapon_g3a3',ammoId:'ammo_rifle',description:'劫匪 +4／警方 +5｜步槍通用子彈'},
  qbz95:{name:'🔫 QBZ-95',robber:5,police:4,assetId:'weapon_qbz95',ammoId:'ammo_rifle',description:'劫匪 +5／警方 +4｜步槍通用子彈'},
  aug_a3:{name:'🔫 AUG A3',robber:4,police:5,assetId:'weapon_aug_a3',ammoId:'ammo_rifle',description:'劫匪 +4／警方 +5｜步槍通用子彈'},
  golden_m4a1:{name:'🏆 黃金 M4A1',robber:6,police:6,assetId:'weapon_golden_m4a1',ammoId:'ammo_rifle',description:'雙方火力 +6｜步槍通用子彈'},
  golden_ak47:{name:'🏆 黃金 AK-47',robber:7,police:5,assetId:'weapon_golden_ak47',ammoId:'ammo_rifle',description:'劫匪 +7／警方 +5｜步槍通用子彈'},
  golden_hk416:{name:'🏆 黃金 HK416',robber:6,police:7,assetId:'weapon_golden_hk416',ammoId:'ammo_rifle',description:'劫匪 +6／警方 +7｜步槍通用子彈'},
  golden_scar_l:{name:'🏆 黃金 SCAR-L',robber:7,police:6,assetId:'weapon_golden_scar_l',ammoId:'ammo_rifle',description:'劫匪 +7／警方 +6｜步槍通用子彈'},
  golden_famas:{name:'🏆 黃金 FAMAS',robber:7,police:6,assetId:'weapon_golden_famas',ammoId:'ammo_rifle',description:'劫匪 +7／警方 +6｜步槍通用子彈'},
  golden_g36c:{name:'🏆 黃金 G36C',robber:6,police:7,assetId:'weapon_golden_g36c',ammoId:'ammo_rifle',description:'劫匪 +6／警方 +7｜步槍通用子彈'},
  golden_qbz95:{name:'🏆 黃金 QBZ-95',robber:7,police:6,assetId:'weapon_golden_qbz95',ammoId:'ammo_rifle',description:'劫匪 +7／警方 +6｜步槍通用子彈'},
  golden_ak12:{name:'🏆 黃金 AK-12',robber:7,police:7,assetId:'weapon_golden_ak12',ammoId:'ammo_rifle',description:'雙方火力 +7｜步槍通用子彈'},
  golden_aug_a3:{name:'🏆 黃金 AUG A3',robber:6,police:7,assetId:'weapon_golden_aug_a3',ammoId:'ammo_rifle',description:'劫匪 +6／警方 +7｜步槍通用子彈'},
  golden_k2:{name:'🏆 黃金 K2',robber:7,police:7,assetId:'weapon_golden_k2',ammoId:'ammo_rifle',description:'雙方火力 +7｜步槍通用子彈'},
  sniper:{name:'🔭 狙擊步槍',robber:2,police:5,assetId:'weapon_sniper',ammoId:'ammo_sniper',description:'劫匪 +2／警方 +5｜狙擊槍通用子彈'},
  m24_sws:{name:'🔭 M24 SWS',robber:3,police:6,assetId:'weapon_m24_sws',ammoId:'ammo_sniper',description:'劫匪 +3／警方 +6｜狙擊槍通用子彈'},
  awp:{name:'🎯 AWP',robber:4,police:6,assetId:'weapon_awp',ammoId:'ammo_sniper',description:'劫匪 +4／警方 +6｜狙擊槍通用子彈'},
  barrett_m82a1:{name:'💥 Barrett M82A1',robber:6,police:6,assetId:'weapon_barrett_m82a1',ammoId:'ammo_sniper',description:'雙方火力 +6｜狙擊槍通用子彈'},
  dragunov_svd:{name:'🔭 Dragunov SVD',robber:4,police:5,assetId:'weapon_dragunov_svd',ammoId:'ammo_sniper',description:'劫匪 +4／警方 +5｜狙擊槍通用子彈'},
  cheytac_m200:{name:'🎯 CheyTac M200',robber:5,police:7,assetId:'weapon_cheytac_m200',ammoId:'ammo_sniper',description:'劫匪 +5／警方 +7｜狙擊槍通用子彈'},
  kar98k:{name:'🪖 Kar98k',robber:3,police:4,assetId:'weapon_kar98k',ammoId:'ammo_sniper',description:'劫匪 +3／警方 +4｜狙擊槍通用子彈'},
  l96a1:{name:'🔭 L96A1',robber:4,police:6,assetId:'weapon_l96a1',ammoId:'ammo_sniper',description:'劫匪 +4／警方 +6｜狙擊槍通用子彈'},
  trg_22:{name:'🎯 TRG-22',robber:4,police:5,assetId:'weapon_trg_22',ammoId:'ammo_sniper',description:'劫匪 +4／警方 +5｜狙擊槍通用子彈'},
  vsk_94:{name:'🌑 VSK-94',robber:5,police:5,assetId:'weapon_vsk_94',ammoId:'ammo_sniper',description:'雙方火力 +5｜狙擊槍通用子彈'},
  psg1:{name:'🔭 PSG1',robber:5,police:6,assetId:'weapon_psg1',ammoId:'ammo_sniper',description:'劫匪 +5／警方 +6｜狙擊槍通用子彈'},
  golden_m24_sws:{name:'🏆 黃金 M24 SWS',robber:5,police:8,assetId:'weapon_golden_m24_sws',ammoId:'ammo_sniper',description:'劫匪 +5／警方 +8｜狙擊槍通用子彈'},
  golden_awp:{name:'🏆 黃金 AWP',robber:6,police:8,assetId:'weapon_golden_awp',ammoId:'ammo_sniper',description:'劫匪 +6／警方 +8｜狙擊槍通用子彈'},
  golden_barrett_m82a1:{name:'🏆 黃金 Barrett M82A1',robber:9,police:9,assetId:'weapon_golden_barrett_m82a1',ammoId:'ammo_sniper',description:'雙方火力 +9｜狙擊槍通用子彈'},
  golden_dragunov_svd:{name:'🏆 黃金 Dragunov SVD',robber:7,police:7,assetId:'weapon_golden_dragunov_svd',ammoId:'ammo_sniper',description:'雙方火力 +7｜狙擊槍通用子彈'},
  golden_cheytac_m200:{name:'🏆 黃金 CheyTac M200',robber:8,police:9,assetId:'weapon_golden_cheytac_m200',ammoId:'ammo_sniper',description:'劫匪 +8／警方 +9｜狙擊槍通用子彈'},
  golden_kar98k:{name:'🏆 黃金 Kar98k',robber:5,police:6,assetId:'weapon_golden_kar98k',ammoId:'ammo_sniper',description:'劫匪 +5／警方 +6｜狙擊槍通用子彈'},
  golden_l96a1:{name:'🏆 黃金 L96A1',robber:6,police:8,assetId:'weapon_golden_l96a1',ammoId:'ammo_sniper',description:'劫匪 +6／警方 +8｜狙擊槍通用子彈'},
  golden_trg_22:{name:'🏆 黃金 TRG-22',robber:7,police:7,assetId:'weapon_golden_trg_22',ammoId:'ammo_sniper',description:'雙方火力 +7｜狙擊槍通用子彈'},
  golden_vsk_94:{name:'🏆 黃金 VSK-94',robber:8,police:7,assetId:'weapon_golden_vsk_94',ammoId:'ammo_sniper',description:'劫匪 +8／警方 +7｜狙擊槍通用子彈'},
  golden_psg1:{name:'🏆 黃金 PSG1',robber:8,police:8,assetId:'weapon_golden_psg1',ammoId:'ammo_sniper',description:'雙方火力 +8｜狙擊槍通用子彈'}
};
shotgunSeries.forEach(shotgun=>{
  const regularKey=`shotgun_${shotgun.key}`;
  const goldenKey=`golden_shotgun_${shotgun.key}`;
  const goldenRobber=Math.min(9,shotgun.robber+2);
  const goldenPolice=Math.min(9,shotgun.police+2);
  heistWeapons[regularKey]={
    name:`💥 ${shotgun.name}`,
    robber:shotgun.robber,
    police:shotgun.police,
    assetId:`weapon_${regularKey}`,
    ammoId:'ammo_shotgun',
    description:`劫匪 +${shotgun.robber}／警方 +${shotgun.police}｜霰彈槍通用子彈`
  };
  heistWeapons[goldenKey]={
    name:`🏆 黃金${shotgun.name}`,
    robber:goldenRobber,
    police:goldenPolice,
    assetId:`weapon_${goldenKey}`,
    ammoId:'ammo_shotgun',
    description:`劫匪 +${goldenRobber}／警方 +${goldenPolice}｜霰彈槍通用子彈`
  };
});
function wantedProfile(g,u) {
  return db.prepare('SELECT * FROM wanted_profiles WHERE guild_id=? AND user_id=?').get(g,u)
    ||{guild_id:g,user_id:u,wanted_score:0,bounty_amount:0,last_heist_at:null,last_captured_at:null};
}
function wantedRank(score) {
  if(score>=80) return '☠️ 頭號通緝犯';
  if(score>=55) return '🔴 高度通緝';
  if(score>=30) return '🟠 危險人物';
  return '🟡 可疑人士';
}
function registerWantedHeist(g,u,reward,scoreGain,reason) {
  const now=Date.now(),current=wantedProfile(g,u);
  const wantedScore=Math.min(WANTED_MAX_SCORE,Math.max(0,current.wanted_score+scoreGain));
  const bountyGain=Math.max(10_000,Math.floor(Math.max(0,reward)*0.12));
  const bountyAmount=Math.min(WANTED_MAX_BOUNTY,Math.max(0,current.bounty_amount+bountyGain));
  db.prepare(`INSERT INTO wanted_profiles(guild_id,user_id,wanted_score,bounty_amount,last_heist_at,updated_at)
    VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(guild_id,user_id) DO UPDATE SET
      wanted_score=excluded.wanted_score,bounty_amount=excluded.bounty_amount,last_heist_at=excluded.last_heist_at,updated_at=CURRENT_TIMESTAMP`)
    .run(g,u,wantedScore,bountyAmount,now);
  return {wantedScore,bountyAmount,bountyGain,rank:wantedRank(wantedScore),reason};
}
function bountyHunterWeapons(g,u) {
  return Object.entries(heistWeapons)
    .map(([weaponId,weapon])=>({weaponId,weapon}))
    .filter(({weapon})=>assetQuantity(g,u,weapon.assetId)>0&&assetQuantity(g,u,weapon.ammoId)>0)
    .sort((a,b)=>b.weapon.police-a.weapon.police||a.weapon.name.localeCompare(b.weapon.name,'zh-TW'));
}
function bountyHuntSuccessChance(profile,weapon) {
  return Math.max(25,Math.min(85,42+weapon.police*5+Math.floor(profile.wanted_score/10)));
}
function bountyHuntCooldownRemaining(g,u,now=Date.now()) {
  const last=db.prepare('SELECT created_at FROM bounty_hunts WHERE guild_id=? AND hunter_id=? ORDER BY id DESC LIMIT 1').get(g,u)?.created_at||0;
  return Math.max(0,last+BOUNTY_HUNT_COOLDOWN_MS-now);
}
function executeBountyHunt(g,hunterId,targetId,weaponId,now=Date.now()) {
  if(hunterId===targetId) throw new Error('不能追捕自己');
  const weapon=heistWeapons[weaponId];
  if(!weapon||assetQuantity(g,hunterId,weapon.assetId)<1||assetQuantity(g,hunterId,weapon.ammoId)<1) throw new Error('請選擇自己持有且備有彈藥的武器');
  db.exec('BEGIN IMMEDIATE');
  try {
    if(bountyHuntCooldownRemaining(g,hunterId,now)>0) throw new Error(`警方任務冷卻中，還要 ${jailText(bountyHuntCooldownRemaining(g,hunterId,now))}`);
    if(jailRemaining(g,targetId)||hospitalRemaining(g,targetId)) throw new Error('這名通緝犯目前已被拘留或住院，無法追捕');
    const profile=wantedProfile(g,targetId);
    if(profile.wanted_score<1||profile.bounty_amount<1) throw new Error('這名玩家目前沒有可接取的警方懸賞');
    const chance=bountyHuntSuccessChance(profile,weapon),success=Math.random()*100<chance;
    const ammoBefore=assetQuantity(g,hunterId,weapon.ammoId),ammoAfter=ammoBefore-1;
    setAssetQuantity(g,hunterId,weapon.ammoId,ammoAfter);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(g,hunterId,0,balance(g,hunterId),'bounty_hunt_ammo',hunterId,`${weapon.name} 執行賞金追捕消耗 ${assetCatalog[weapon.ammoId].name} x1｜剩餘 ${ammoAfter}`);
    let payout=0,targetLoss=0,releaseAt=null;
    if(success) {
      const targetBefore=balance(g,targetId);
      payout=Math.min(profile.bounty_amount,targetBefore);
      targetLoss=payout;
      if(payout>0) {
        const targetNext=targetBefore-payout,hunterBefore=balance(g,hunterId),hunterNext=hunterBefore+payout;
        db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(targetNext,g,targetId);
        db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(hunterNext,g,hunterId);
        db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
          .run(g,targetId,-payout,targetNext,'bounty_forfeit',hunterId,'遭賞金獵人逮捕，沒收通緝懸賞金');
        db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
          .run(g,hunterId,payout,hunterNext,'bounty_reward',targetId,'警方賞金獵人追捕獎金');
      }
      releaseAt=now+3*60_000;
      db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason')
        .run(g,targetId,releaseAt,'遭賞金獵人逮捕');
      db.prepare('UPDATE wanted_profiles SET wanted_score=0,bounty_amount=0,last_captured_at=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?')
        .run(now,g,targetId);
    }
    db.prepare('INSERT INTO bounty_hunts(guild_id,hunter_id,target_id,weapon_id,success_chance,bounty_paid,outcome,created_at) VALUES(?,?,?,?,?,?,?,?)')
      .run(g,hunterId,targetId,weaponId,chance,payout,success?'captured':'escaped',now);
    db.exec('COMMIT');
    return {success,chance,weapon,profile,payout,targetLoss,releaseAt,ammoAfter};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function weaponAmmoIdForAsset(assetId) {
  return Object.values(heistWeapons).find(weapon=>weapon.assetId===assetId)?.ammoId||null;
}
const universalAmmoLabels={
  ammo_pistol:'手槍通用子彈',
  ammo_rifle:'步槍通用子彈',
  ammo_shotgun:'霰彈槍通用子彈',
  ammo_sniper:'狙擊槍通用子彈'
};
for(const weapon of Object.values(heistWeapons)) {
  const asset=assetCatalog[weapon.assetId],ammoLabel=universalAmmoLabels[weapon.ammoId];
  if(asset&&ammoLabel) asset.description=asset.description.replace(/每次行動消耗[^。]+。/,`每次行動消耗${ammoLabel} ×1。`);
}
const heistWeaponSections={
  handgun:{label:'手槍',emoji:'🔫',weaponIds:['pistol','glock17','sig_p226','hk_usp','colt_1911','fn_five_seven','desert_eagle_50ae','beretta_92fs','cz75','walther_p99','m9a3']},
  golden_handgun:{label:'黃金手槍',emoji:'✨',weaponIds:['golden_desert_eagle_50ae','golden_glock17','golden_sig_p226','golden_hk_usp','golden_fn_five_seven','golden_colt_1911','golden_beretta_92fs','golden_cz75','golden_walther_p99','golden_p08_luger']},
  assault_rifle:{label:'突擊步槍',emoji:'🎯',weaponIds:['rifle','m4a1','hk416','scar_l','ak47','ak74m','ak12','fn_fal','g3a3','qbz95','aug_a3']},
  shotgun:{label:'霰彈槍',emoji:'💥',weaponIds:['shotgun',...shotgunSeries.map(shotgun=>`shotgun_${shotgun.key}`)]},
  sniper_rifle:{label:'狙擊槍',emoji:'🔭',weaponIds:['sniper','m24_sws','awp','barrett_m82a1','dragunov_svd','cheytac_m200','kar98k','l96a1','trg_22','vsk_94','psg1']},
  golden_weapon:{label:'黃金武器',emoji:'🏆',weaponIds:['golden_m4a1','golden_ak47','golden_hk416','golden_scar_l','golden_famas','golden_g36c','golden_qbz95','golden_ak12','golden_aug_a3','golden_k2']},
  golden_shotgun:{label:'黃金霰彈槍',emoji:'🌠',weaponIds:shotgunSeries.map(shotgun=>`golden_shotgun_${shotgun.key}`)},
  golden_sniper:{label:'黃金狙擊槍',emoji:'🌟',weaponIds:['golden_m24_sws','golden_awp','golden_barrett_m82a1','golden_dragunov_svd','golden_cheytac_m200','golden_kar98k','golden_l96a1','golden_trg_22','golden_vsk_94','golden_psg1']},
  other_weapon:{label:'其他武器',emoji:'🛡️',weaponIds:['smg']}
};
function heistWeaponCategoryRow(token) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`heist_weapon_category:${token}`).setPlaceholder('先選擇武器類型').addOptions(
      Object.entries(heistWeaponSections).map(([value,section])=>({
        label:section.label,value,emoji:section.emoji,description:`查看 ${section.weaponIds.length} 把${section.label}`
      }))
    )
  );
}
function ownedHeistWeaponsInSection(g,u,sectionKey) {
  const section=heistWeaponSections[sectionKey];
  if(!section) return [];
  return section.weaponIds.filter(value=>{
    const weapon=heistWeapons[value];
    return weapon&&assetQuantity(g,u,weapon.assetId)>0;
  });
}
function heistWeaponSelectionRow(token,sectionKey,g,u) {
  const section=heistWeaponSections[sectionKey];
  const ownedWeaponIds=ownedHeistWeaponsInSection(g,u,sectionKey);
  if(!section||!ownedWeaponIds.length) return null;
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`heist_weapon:${token}`).setPlaceholder(`選擇已持有的${section.label}`).addOptions(
      ownedWeaponIds.map(value=>{
        const weapon=heistWeapons[value];
        const ammo=assetQuantity(g,u,weapon.ammoId);
        const ammoName=assetCatalog[weapon.ammoId]?.name||'對應彈藥';
        return {
          label:weapon.name.slice(0,100),
          description:`${weapon.description}｜${ammoName} ${ammo} 箱`.slice(0,100),
          value
        };
      })
    )
  );
}
const casinoSecurityMaxHp=heist=>CASINO_SECURITY_BASE_HP+heist.members.length*CASINO_SECURITY_HP_PER_MEMBER;
function casinoSecurityAttack(heist) {
  const weapons=heist.members.map(memberId=>heistWeapons[heist.weapons.get(memberId)]).filter(Boolean);
  const firepower=weapons.reduce((sum,weapon)=>sum+weapon.robber,0);
  const critical=Math.random()<0.15;
  const damage=Math.max(1,firepower+1+Math.floor(Math.random()*3)+(critical?4:0));
  return {damage,critical,firepower,weapons};
}
function chargeTeamHeistPreparation(g,members,feePerMember=TEAM_HEIST_PREP_FEE) {
  members.forEach(memberId=>ensureWallet(g,memberId));
  db.exec('BEGIN IMMEDIATE');
  try {
    for(const memberId of members) {
      const current=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,memberId).balance;
      if(current<feePerMember) throw new Error(`<@${memberId}> 金幣不足，團隊搶劫入場準備費每人需要 ${fmt(feePerMember)}`);
    }
    for(const memberId of members) {
      const current=db.prepare('SELECT balance FROM wallets WHERE guild_id=? AND user_id=?').get(g,memberId).balance,next=current-feePerMember;
      db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,g,memberId);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,memberId,-feePerMember,next,'heist_prep',memberId,'團隊搶劫入場準備費｜金幣直接銷毀且不退還');
    }
    db.exec('COMMIT');
    return feePerMember*members.length;
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function consumeHeistAmmunition(g,heist) {
  const loadouts=[];
  for(const memberId of heist.members) {
    const weaponId=heist.weapons.get(memberId),weapon=heistWeapons[weaponId];
    if(weapon) loadouts.push({userId:memberId,weaponId,weapon});
  }
  for(const policeId of heist.police) {
    const weaponId=heist.policeWeapons.get(policeId),weapon=heistWeapons[weaponId];
    if(weapon) loadouts.push({userId:policeId,weaponId,weapon});
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    for(const loadout of loadouts) {
      if(assetQuantity(g,loadout.userId,loadout.weapon.assetId)<1) throw new Error(`<@${loadout.userId}> 未持有 ${loadout.weapon.name}，請先到資產商城購買`);
      if(assetQuantity(g,loadout.userId,loadout.weapon.ammoId)<1) throw new Error(`<@${loadout.userId}> 缺少 ${assetCatalog[loadout.weapon.ammoId].name}，請先補充彈藥`);
    }
    for(const loadout of loadouts) {
      const remaining=assetQuantity(g,loadout.userId,loadout.weapon.ammoId)-1;
      setAssetQuantity(g,loadout.userId,loadout.weapon.ammoId,remaining);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,loadout.userId,0,balance(g,loadout.userId),'heist_ammo',loadout.userId,`${loadout.weapon.name} 行動消耗 ${assetCatalog[loadout.weapon.ammoId].name} x1｜剩餘 ${remaining}`);
    }
    db.exec('COMMIT');
    return loadouts.length;
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function ownedHideoutRaidWeapons(g,u) {
  const unique=new Map();
  for(const [weaponId,weapon] of Object.entries(heistWeapons)) {
    if(unique.has(weapon.assetId)) continue;
    if(assetQuantity(g,u,weapon.assetId)<1||assetQuantity(g,u,weapon.ammoId)<1) continue;
    unique.set(weapon.assetId,{weaponId,weapon});
  }
  return [...unique.values()].sort((a,b)=>b.weapon.robber-a.weapon.robber).slice(0,25);
}
function hideoutRaidEmbed(raid,notice='') {
  const property=assetCatalog[raid.propertyId],securityLevel=raid.securityLevel;
  const weapon=raid.weaponId?heistWeapons[raid.weaponId]:null;
  const description=[
    notice,
    `警方鎖定了 <@${raid.userId}> 的藏身處：**${property?.name||'未知據點'}**！`,
    '玩家必須在 **5 分鐘內**返回據點，選擇自己持有且備有彈藥的武器反擊警察。',
    '',
    `🛡️ 保全系統：**Lv.${securityLevel}**`,
    `🚓 攻堅風險：**${raid.triggerChance}%**`,
    `🔫 目前武器：**${weapon?.name||'尚未選擇'}**`,
    '',
    '成功可守住藏身處；失敗、撤離或逾時會被逮捕，並扣除部分隨身金幣。房產與藏身處升級不會消失。'
  ].filter(Boolean).join('\n');
  return new EmbedBuilder().setColor(raid.returned?0xE53935:0xF5B942).setTitle('🚨 隨機事件｜警察攻堅').setDescription(description);
}
function hideoutRaidRows(token,raid) {
  if(!raid.returned) return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`hideout_raid_return:${token}`).setLabel('返回藏身處').setEmoji('🏚️').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`hideout_raid_abandon:${token}`).setLabel('棄守撤離').setEmoji('🏃').setStyle(ButtonStyle.Secondary)
  )];
  const weapons=ownedHideoutRaidWeapons(raid.guildId,raid.userId);
  const rows=[];
  if(weapons.length) rows.push(new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`hideout_raid_weapon:${token}`).setPlaceholder('選擇持有且備有彈藥的武器').addOptions(
      ...weapons.map(({weaponId,weapon})=>({
        label:weapon.name.slice(0,100),
        description:`反擊火力 +${weapon.robber}｜消耗 ${assetCatalog[weapon.ammoId]?.name||'彈藥'} ×1`.slice(0,100),
        value:weaponId,
        default:raid.weaponId===weaponId
      }))
    )
  ));
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`hideout_raid_fight:${token}`).setLabel('反擊警察').setEmoji('🔫').setStyle(ButtonStyle.Danger).setDisabled(!raid.weaponId),
    new ButtonBuilder().setCustomId(`hideout_raid_abandon:${token}`).setLabel('棄守撤離').setEmoji('🏃').setStyle(ButtonStyle.Secondary)
  ));
  return rows;
}
function applyHideoutRaidLoss(raid,reason) {
  const securityLevel=raid.securityLevel;
  const jailDurationMs=Math.max(2*60_000,5*60_000-securityLevel*30_000);
  const releaseAt=Date.now()+jailDurationMs;
  db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason')
    .run(raid.guildId,raid.userId,releaseAt,'藏身處遭警察攻堅');
  db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(raid.guildId,raid.userId);
  db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(raid.guildId,raid.userId);
  const current=Math.max(0,balance(raid.guildId,raid.userId));
  const fine=Math.min(100_000,Math.floor(current*0.03));
  if(fine>0) changeBalance(raid.guildId,raid.userId,-fine,'police_raid',raid.userId,`藏身處警察攻堅失敗｜${reason}`);
  return {fine,jailDurationMs};
}
function hideoutRaidLossEmbed(raid,result,reason) {
  return new EmbedBuilder().setColor(0xD94A4A).setTitle('🚔 藏身處攻堅失敗').setDescription(
    `<@${raid.userId}> ${reason}\n\n警方控制了現場，玩家遭逮捕 **${Math.ceil(result.jailDurationMs/1000)} 秒**，並沒收 **${fmt(result.fine)}** 金幣。\n房產、藏身處升級與展示資產均已保留。`
  );
}
async function maybeLaunchHideoutRaid(channel,heist) {
  if(!channel?.send) return false;
  const row=hideoutRecord(heist.guildId,heist.leaderId);
  if(!row||[...activeHideoutRaids.values()].some(raid=>raid.guildId===heist.guildId&&raid.userId===heist.leaderId)) return false;
  const securityLevel=Number(row.security_level||0);
  const triggerChance=Math.max(40,Math.min(65,65-securityLevel*5));
  if(Math.random()*100>=triggerChance) return false;
  const token=Math.random().toString(36).slice(2,10);
  const raid={guildId:heist.guildId,userId:heist.leaderId,propertyId:row.property_id,securityLevel,triggerChance,returned:false,weaponId:null,resolved:false,messageId:null};
  activeHideoutRaids.set(token,raid);
  const message=await channel.send({content:`🚨 <@${raid.userId}> 你的藏身處遭到警方突襲！`,embeds:[hideoutRaidEmbed(raid)],components:hideoutRaidRows(token,raid)});
  raid.messageId=message.id;
  setTimeout(async()=>{
    const current=activeHideoutRaids.get(token);
    if(!current||current.resolved) return;
    current.resolved=true;
    activeHideoutRaids.delete(token);
    const result=applyHideoutRaidLoss(current,'未在時限內返回藏身處，攻堅小隊破門逮捕玩家。');
    try { await message.edit({content:`⏰ <@${current.userId}> 藏身處攻堅已結束。`,embeds:[hideoutRaidLossEmbed(current,result,'未在時限內返回藏身處，攻堅小隊破門逮捕玩家。')],components:[]}); }
    catch(error) { console.error('藏身處攻堅逾時訊息更新失敗:',error.message); }
  },5*60_000);
  return true;
}
const heistTacticalItems={
  molotov:{name:'🔥 燃燒瓶',price:12000,description:'製造突破空間，讓劫匪槍枝火力 +2。',robberFirepowerBonus:2},
  flashbang:{name:'💥 閃光彈',price:10000,description:'擾亂警方武器壓制，使其降低 3%。',policeWeaponSuppression:3},
  smoke:{name:'🌫️ 煙霧彈',price:9000,description:'遮蔽撤離視線，最終成功率 +3%。',escapeChanceBonus:3},
  poison_gas:{name:'☣️ 毒氣彈',price:16000,description:'高價化學干擾，NPC 基礎警力降低 3%。',npcPoliceSuppression:3},
  grenade:{name:'💣 手榴彈',price:18000,description:'強制突破防線，讓劫匪槍枝火力 +3。',robberFirepowerBonus:3},
  tear_gas:{name:'🫧 催淚瓦斯',price:8000,description:'迫使警方分散隊形，總警方壓制降低 2%。',policePressureSuppression:2}
};
function heistTacticalPurchases(heist) {
  if(!(heist.tacticalItems instanceof Map)) heist.tacticalItems=new Map();
  return heist.tacticalItems;
}
function heistTacticalModifiers(heist) {
  const purchases=heistTacticalPurchases(heist);
  return Object.entries(heistTacticalItems).reduce((modifiers,[itemId,item])=>{
    if(!purchases.has(itemId)) return modifiers;
    modifiers.robberFirepowerBonus+=item.robberFirepowerBonus||0;
    modifiers.policeWeaponSuppression+=item.policeWeaponSuppression||0;
    modifiers.escapeChanceBonus+=item.escapeChanceBonus||0;
    modifiers.npcPoliceSuppression+=item.npcPoliceSuppression||0;
    modifiers.policePressureSuppression+=item.policePressureSuppression||0;
    return modifiers;
  },{robberFirepowerBonus:0,policeWeaponSuppression:0,escapeChanceBonus:0,npcPoliceSuppression:0,policePressureSuppression:0});
}
function heistTacticalSummary(heist) {
  const purchases=heistTacticalPurchases(heist);
  const rows=[...purchases.entries()].map(([itemId,purchase])=>{
    const item=heistTacticalItems[itemId];
    return item?`${item.name}（<@${purchase.buyerId}>）`:'未知耗材';
  });
  return rows.length?rows.join('、'):'未選購';
}
function heistTacticalShopRow(token,heist) {
  const complete=heistTacticalPurchases(heist).size>=Object.keys(heistTacticalItems).length;
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`heist_tactical_shop:${token}`).setLabel(complete?'戰術耗材已備齊':'選購戰術耗材').setEmoji('🧨').setStyle(ButtonStyle.Secondary).setDisabled(complete)
  );
}
function heistTacticalItemRow(token,heist) {
  const purchases=heistTacticalPurchases(heist);
  const options=Object.entries(heistTacticalItems).filter(([itemId])=>!purchases.has(itemId)).map(([itemId,item])=>({
    label:item.name.replace(/^[^\p{L}\p{N}]+/u,'').slice(0,100),value:itemId,description:`${fmt(item.price)}｜${item.description}`.slice(0,100)
  }));
  return options.length?new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`heist_tactical_item:${token}`).setPlaceholder('每類全隊限購 1 次｜任務後自動作廢').addOptions(options)
  ):null;
}
function buyHeistTacticalItem(g,heist,userId,itemId) {
  if(!heist||heist.lobbyClosed) throw new Error('這次搶劫的準備階段已結束，不能再購買戰術耗材');
  if(!heist.members.includes(userId)) throw new Error('只有本次劫匪隊伍成員可以購買戰術耗材');
  const item=heistTacticalItems[itemId],purchases=heistTacticalPurchases(heist);
  if(!item) throw new Error('找不到這項戰術耗材');
  if(purchases.has(itemId)) throw new Error(`${item.name} 本次行動已有人購買；每類全隊限購 1 次`);
  if(balance(g,userId)<item.price) throw new Error(`${item.name} 需要 ${fmt(item.price)}，你的金幣不足`);
  const next=changeBalance(g,userId,-item.price,'heist_tactical',userId,`團隊搶銀行準備｜購入本次限定${item.name}`);
  purchases.set(itemId,{buyerId:userId,price:item.price});
  return {item,next};
}
function heistVehicleRow(token,heist) {
  const vehicles=ownedHeistVehicles(heist.guildId,heist.leaderId).slice(0,24);
  const options=[{
    label:'預設接應車',description:'不使用私人載具，沒有額外載具加成',value:'default',default:!heist.vehicleId
  },...vehicles.map(row=>{
    const asset=assetCatalog[row.asset_id],buffId=ensureAssetBuff(heist.guildId,heist.leaderId,row.asset_id);
    const bonus=Math.max(0,(assetBuffs[buffId]?.heist||0)*assetBuffPower(row.asset_id));
    return {
      label:asset.name.slice(0,100),
      description:`${asset.category}｜${assetBuffs[buffId]?.name||'無登記增益'}｜搶劫 +${bonus}%`.slice(0,100),
      value:row.asset_id,
      default:heist.vehicleId===row.asset_id
    };
  })];
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`heist_vehicle:${token}`).setPlaceholder('隊長可選擇自己的逃跑載具').addOptions(...options)
  );
}
function heistPoliceTacticRow(token,selected=null) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`heist_police_tactic:${token}`)
      .setPlaceholder('選擇本次警方部署戰術')
      .addOptions(Object.entries(heistPoliceTactics).map(([value,tactic])=>({
        label:tactic.name.replace(/^[^\p{L}\p{N}]+/u,'').slice(0,100),
        description:tactic.description.slice(0,100),
        value,
        default:value===selected
      })))
  );
}
function heistPoliceVehicleRow(token,selected=null) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`heist_police_vehicle:${token}`)
      .setPlaceholder('選擇本次警方追捕載具')
      .addOptions(Object.entries(heistPoliceVehicles).map(([value,vehicle])=>({
        label:vehicle.name.replace(/^[^\p{L}\p{N}]+/u,'').slice(0,100),
        description:vehicle.description.slice(0,100),
        value,
        default:value===selected
      })))
  );
}
function heistLobbyRows(token,heist) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`heist_informant:${token}:no`).setLabel('拒絕成為線人').setEmoji('🤐').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`heist_informant:${token}:yes`).setLabel('秘密協助警方').setEmoji('🕵️').setStyle(ButtonStyle.Danger)
    ),
    heistWeaponCategoryRow(token),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`heist_police_join:${token}`).setLabel('加入警方阻止搶劫').setEmoji('🚓').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`heist_police_action:${token}:confront`).setLabel('正面對抗劫匪').setEmoji('🛡️').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`heist_police_action:${token}:reinforce`).setLabel('呼叫增援').setEmoji('📢').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`heist_police_tactic_menu:${token}`).setLabel('警方部署').setEmoji('🗺️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`heist_scout:${token}:menu`).setLabel('偵查行動情報').setEmoji('🔎').setStyle(ButtonStyle.Secondary)
    ),
    heistVehicleRow(token,heist),
    heistPrepRow(token).addComponents(...heistTacticalShopRow(token,heist).components)
  ];
}
function heistReadiness(heist) {
  return {
    missingFaction:heist.members.filter(id=>!heist.informantChoices.has(id)),
    missingReady:heist.members.filter(id=>!heist.ready.has(id)),
    missingWeapons:heist.members.filter(id=>!heist.weapons.has(id)),
    missingPoliceWeapons:[...heist.police].filter(id=>!heist.policeWeapons.has(id)),
    missingPoliceActions:[...heist.police].filter(id=>!heist.policeActions.has(id)),
    missingPoliceTactics:[...heist.police].filter(id=>!heist.policeTactics.has(id)),
    missingPoliceVehicles:[...heist.police].filter(id=>!heist.policeVehicles.has(id))
  };
}
function heistMentionList(ids) {
  return ids.length?ids.map(id=>`<@${id}>`).join('、'):'無';
}
function heistCaptainStatus(heist) {
  const status=heistReadiness(heist);
  const remaining=Math.max(0,Math.ceil((heist.factionDeadline-Date.now())/1000));
  return `📋 **搶劫隊伍準備狀態**\n`+
    `• 逃跑載具：${selectedHeistVehicleName(heist)}（成功率 +${selectedHeistVehicleBonus(heist)}%）\n`+
    `• 同行寵物：成功率 +${teamPetHeistBonus(heist).toFixed(1)}%（全隊合計上限 10%）\n`+
    `• 戰術耗材：${heistTacticalSummary(heist)}\n`+
    `• ${heistHeatSummary(heist.heatLevel||0)}\n`+
    `• 尚未選擇陣營：${heistMentionList(status.missingFaction)}\n`+
    `• 尚未完成準備：${heistMentionList(status.missingReady)}\n`+
    `• 劫匪尚未選槍：${heistMentionList(status.missingWeapons)}\n`+
    `• 警方尚未選槍：${heistMentionList(status.missingPoliceWeapons)}\n`+
    `• 警方尚未選擇行動：${heistMentionList(status.missingPoliceActions)}\n`+
    `• 警方尚未選擇戰術：${heistMentionList(status.missingPoliceTactics)}\n`+
    `• 警方尚未選擇載具：${heistMentionList(status.missingPoliceVehicles)}\n\n`+
    `${heist.factionLocked?'🔒 陣營選擇已截止；逾時未選者已自動成為搶匪。':`⏳ 陣營選擇剩餘約 ${remaining} 秒。`}\n`+
    `線人身分仍會保密，隊長只能看到誰尚未完成選擇。`;
}
function heistLootChoiceRow(token,heist) {
  const canPush=!heistVaultContents[heist.vaultId]?.fixedReward&&!heistBanks[heist.bankId]?.sundayOnly;
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`heist_loot:${token}:safe`).setLabel('見好就收').setEmoji('🧳').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`heist_loot:${token}:push`).setLabel('加碼搜刮').setEmoji('💎').setStyle(ButtonStyle.Danger).setDisabled(!canPush)
  );
}
function heistLootChoiceEmbed(heist) {
  const vault=heistVaultContents[heist.vaultId],canPush=!vault.fixedReward&&!heistBanks[heist.bankId]?.sundayOnly;
  const pushText=canPush?`💎 **加碼搜刮**：普通戰利品 **+${Math.round((HEIST_PUSH_LOOT_MULTIPLIER-1)*100)}%**、最終成功率 **-${HEIST_PUSH_CHANCE_PENALTY}%**；成功後熱度 +2。`:'💎 **加碼搜刮**：週日寶庫與固定地契沿用原本結算規則，無額外可搬運戰利品。';
  return new EmbedBuilder().setColor(0xF5B942).setTitle('💼 取得戰利品後，下一步？').setDescription(`金庫：**${vault.name}**\n\n${heistHeatSummary(heist.heatLevel||0)}\n\n🧳 **見好就收**：立刻撤離，不額外降低成功率；成功後熱度 +1。\n${pushText}\n\n隊長請在全隊進入追捕前做出決定。`);
}
function burglaryLobbyRow(token,disabled=false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`burglary_join:${token}`).setLabel('加入闖空門').setEmoji('🥷').setStyle(ButtonStyle.Primary).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`burglary_start:${token}`).setLabel('開始行動').setEmoji('🏚️').setStyle(ButtonStyle.Success).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`burglary_cancel:${token}`).setLabel('取消行動').setEmoji('✖️').setStyle(ButtonStyle.Secondary).setDisabled(disabled)
  );
}
function burglaryLobbyEmbed(lobby) {
  const chance=Math.round(burglarySuccessRate(lobby.members.size)*100);
  const target=lobby.targetId?`<@${lobby.targetId}> 的住處`:'隨機無人住宅';
  return new EmbedBuilder().setColor(0x455A64).setTitle('🏚️ 多人闖空門｜集合中').setDescription(
    `隊長：<@${lobby.leaderId}>\n目標：**${target}**\n成員：${[...lobby.members].map(id=>`<@${id}>`).join('、')}\n人數：**${lobby.members.size}/4**\n目前成功率：**${chance}%**\n\n每名成員開始時消耗 **10 體力**；成功後平均分贓，失敗則全員關進迷子的小黑屋 2 分鐘。`
  );
}
function burglarySuccessRate(memberCount=1) {
  const members=Math.max(1,Math.min(4,Math.floor(Number(memberCount)||1)));
  return Math.min(BURGLARY_MAX_SUCCESS_RATE,BURGLARY_BASE_SUCCESS_RATE+(members-1)*BURGLARY_MEMBER_SUCCESS_BONUS);
}
function randomBurglaryTheft(targetCoins,random=Math.random) {
  if(!Number.isSafeInteger(targetCoins)||targetCoins<=0) return 0;
  const maximum=Math.floor(targetCoins*0.30);
  if(maximum<1) return 0;
  const minimum=Math.min(maximum,Math.max(1,Math.floor(targetCoins*0.15)));
  const roll=Math.min(0.9999999999999999,Math.max(0,Number(random())||0));
  return minimum+Math.floor(roll*(maximum-minimum+1));
}
const heistPoliceTactics={
  roadblock:{name:'🚧 設置路障',description:'克制接應車輛；命中時提供 10% 壓制，否則 2%。'},
  air_intercept:{name:'🚁 空中攔截',description:'克制直升機撤離；命中時提供 10% 壓制，否則 2%。'},
  k9_blockade:{name:'🐕 警犬封鎖',description:'克制下水道撤離；命中時提供 10% 壓制，否則 2%。'},
  sniper:{name:'🎯 狙擊部署',description:'正面對抗時提供 5% 壓制，呼叫增援時提供 3%。'},
  tracker:{name:'📡 安裝追蹤器',description:'提供 4% 壓制，並削弱逃跑載具與藏身處加成。'}
};
const heistPoliceVehicles={
  patrol_car:{name:'🚓 標準巡邏警車',description:'全地形基礎追捕載具，穩定提供 2% 壓制。'},
  interceptor:{name:'🏎️ 高速攔截警車',description:'克制接應車輛；命中提供 6% 壓制，其他路線 1%。'},
  swat_armored:{name:'🚔 特勤裝甲車',description:'正面對抗時提供 5% 壓制，呼叫增援時提供 3%。'},
  police_helicopter:{name:'🚁 警用直升機',description:'克制直升機撤離；命中提供 7% 壓制，其他路線 1%。'},
  k9_transport:{name:'🐕 警犬運輸車',description:'克制下水道撤離；命中提供 6% 壓制，其他路線 1%。'}
};
function heistNpcPolicePressure(heist) {
  const bank=heistBanks[heist.bankId];
  if(Number.isFinite(bank?.policePressure)) return bank.policePressure;
  if(bank?.sundayOnly||bank?.museumTarget||(bank?.reward||0)>=100000) return 9;
  if((bank?.reward||0)>=50000) return 7;
  return 3;
}
function heistPoliceTacticModifiers(heist) {
  const tacticPressures=[];
  let trackerCount=0;
  const counts=new Map();
  for(const [policeId,tactic] of heist.policeTactics||[]) {
    counts.set(tactic,(counts.get(tactic)||0)+1);
    if(tactic==='roadblock') tacticPressures.push(heist.plan==='car'?10:2);
    else if(tactic==='air_intercept') tacticPressures.push(heist.plan==='helicopter'?10:2);
    else if(tactic==='k9_blockade') tacticPressures.push(heist.plan==='sewer'?10:2);
    else if(tactic==='sniper') tacticPressures.push(heist.policeActions.get(policeId)==='confront'?5:3);
    else if(tactic==='tracker') { tacticPressures.push(4); trackerCount+=1; }
  }
  return {
    counts,
    tacticalPressure:Math.max(0,...tacticPressures),
    vehicleSuppression:Math.min(6,trackerCount*2),
    hideoutSuppression:Math.min(6,trackerCount*2)
  };
}
function heistPoliceTacticSummary(heist) {
  const {counts}=heistPoliceTacticModifiers(heist);
  if(!counts.size) return 'NPC 基礎警力';
  return [...counts.entries()].map(([id,count])=>`${heistPoliceTactics[id]?.name||id} ×${count}`).join('、');
}
function heistPoliceVehicleModifiers(heist) {
  const counts=new Map();
  const pressures=[];
  for(const [policeId,vehicleId] of heist.policeVehicles||[]) {
    counts.set(vehicleId,(counts.get(vehicleId)||0)+1);
    if(vehicleId==='patrol_car') pressures.push(2);
    else if(vehicleId==='interceptor') pressures.push(heist.plan==='car'?6:1);
    else if(vehicleId==='swat_armored') pressures.push(heist.policeActions.get(policeId)==='confront'?5:3);
    else if(vehicleId==='police_helicopter') pressures.push(heist.plan==='helicopter'?7:1);
    else if(vehicleId==='k9_transport') pressures.push(heist.plan==='sewer'?6:1);
  }
  return {
    counts,
    policeVehiclePressure:Math.min(10,pressures.reduce((sum,value)=>sum+value,0))
  };
}
function heistPoliceVehicleSummary(heist) {
  const {counts}=heistPoliceVehicleModifiers(heist);
  if(!counts.size) return 'NPC 標準巡邏車';
  return [...counts.entries()].map(([id,count])=>`${heistPoliceVehicles[id]?.name||id} ×${count}`).join('、');
}
function heistCombatModifiers(heist) {
  const robberValues=[...heist.weapons.values()].map(id=>heistWeapons[id]?.robber||0);
  const policeValues=[...heist.policeWeapons.values()].map(id=>heistWeapons[id]?.police||0);
  const tactical=heistTacticalModifiers(heist);
  const baseRobberFirepower=robberValues.length?Math.round(robberValues.reduce((a,b)=>a+b,0)/robberValues.length):0;
  const robberFirepower=baseRobberFirepower+tactical.robberFirepowerBonus;
  const confrontingPolice=[...heist.policeActions.values()].filter(action=>action==='confront').length;
  const reinforcingPolice=[...heist.policeActions.values()].filter(action=>action==='reinforce').length;
  const rawPoliceWeaponPressure=Math.min(TEAM_HEIST_POLICE_WEAPON_PRESSURE_CAP,Math.round(policeValues.reduce((a,b)=>a+b,0)*0.6));
  const policeWeaponPressure=Math.max(0,rawPoliceWeaponPressure-tactical.policeWeaponSuppression);
  const confrontationPressure=confrontingPolice*TEAM_HEIST_POLICE_CONFRONT_PRESSURE;
  const reinforcementPressure=reinforcingPolice*TEAM_HEIST_POLICE_REINFORCE_PRESSURE;
  const informantPressure=heist.informants.size*4;
  const npcPolicePressure=Math.max(0,heistNpcPolicePressure(heist)-tactical.npcPoliceSuppression);
  const tactic=heistPoliceTacticModifiers(heist);
  const policeVehicles=heistPoliceVehicleModifiers(heist);
  const playerPolicePressure=heist.police.size*TEAM_HEIST_POLICE_MEMBER_PRESSURE+policeWeaponPressure+confrontationPressure+reinforcementPressure;
  const policePressureCap=npcPolicePressure+Math.round(10*Math.min(1,heist.police.size/Math.max(1,heist.members.length)));
  const activePolicePressure=Math.max(npcPolicePressure,Math.min(playerPolicePressure,policePressureCap));
  const policePressure=Math.max(0,activePolicePressure+tactic.tacticalPressure+policeVehicles.policeVehiclePressure+informantPressure-tactical.policePressureSuppression);
  return {
    robberFirepower,baseRobberFirepower,policePressure,playerPolicePressure,activePolicePressure,policePressureCap,npcPolicePressure,policeWeaponPressure,rawPoliceWeaponPressure,informantPressure,
    confrontingPolice,reinforcingPolice,confrontationPressure,reinforcementPressure,...tactical,...tactic,...policeVehicles
  };
}
function hotBankFor(daysFromToday=0) {
  const date=new Date(Date.now()+daysFromToday*86400000);
  const key=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
  const ids=Object.entries(heistBanks).filter(([,bank])=>!bank.sundayOnly&&bank.hotEligible!==false).map(([id])=>id), hash=[...key].reduce((sum,ch)=>sum+ch.charCodeAt(0),0);
  return {id:ids[hash%ids.length],date:key};
}
function getTeam(g,u) {
  const member=db.prepare('SELECT team_id FROM team_members WHERE guild_id=? AND user_id=?').get(g,u);
  if(!member) return null;
  const team=db.prepare('SELECT * FROM teams WHERE id=? AND guild_id=?').get(member.team_id,g);
  if(!team) return null;
  return {...team,members:db.prepare('SELECT user_id FROM team_members WHERE guild_id=? AND team_id=?').all(g,team.id).map(row=>row.user_id)};
}
function normalizeTeamName(value) {
  const name=value?.trim().replace(/\s+/g,' ').replace(/@/g,'＠');
  return name||null;
}
function teamDisplayName(team) { return team.name||`未命名隊伍 #${team.id}`; }
function staminaMax(g,u) {
  const row=db.prepare('SELECT bonus_day,bonus FROM stamina_bonus WHERE guild_id=? AND user_id=?').get(g,u);
  return Math.max(20,BASE_STAMINA+(row?.bonus_day===taipeiDay()?row.bonus:0)+assetStaminaBonus(g,u)+Math.round(petBonus(g,u,'stamina')));
}
function effects(g,u) {
  db.prepare('INSERT OR IGNORE INTO event_effects(guild_id,user_id) VALUES(?,?)').run(g,u);
  return db.prepare('SELECT * FROM event_effects WHERE guild_id=? AND user_id=?').get(g,u);
}
const effectActive=(g,u,key)=>effects(g,u)[key]>Date.now();
const workMultiplier=(g,u)=>(effectActive(g,u,'double_work_until')?2:1)*weeklyWorkMultiplier()*assetWorkBonus(g,u)*(1+petBonus(g,u,'work'));
function stamina(g,u) {
  const today=taipeiDay();
  db.prepare('INSERT OR IGNORE INTO player_stats(guild_id,user_id,stamina,stamina_day) VALUES(?,?,?,?)').run(g,u,BASE_STAMINA,today);
  const row=db.prepare('SELECT stamina,stamina_day FROM player_stats WHERE guild_id=? AND user_id=?').get(g,u);
  if(row.stamina_day!==today) {
    const max=staminaMax(g,u);
    db.prepare('UPDATE player_stats SET stamina=?,stamina_day=? WHERE guild_id=? AND user_id=?').run(max,today,g,u);
    return max;
  }
  return row.stamina;
}
function dailyStaminaRestoreClaimed(g,u) {
  return db.prepare('SELECT claim_day FROM daily_stamina_restore WHERE guild_id=? AND user_id=?').get(g,u)?.claim_day===taipeiDay();
}
function claimDailyStaminaRestore(g,u) {
  const current=stamina(g,u),max=staminaMax(g,u),today=taipeiDay();
  if(current>=max) throw new Error('目前體力已滿，請消耗體力後再使用今日免費恢復');
  db.exec('BEGIN IMMEDIATE');
  try {
    const claimed=db.prepare(`
      INSERT INTO daily_stamina_restore(guild_id,user_id,claim_day) VALUES(?,?,?)
      ON CONFLICT(guild_id,user_id) DO UPDATE SET
        claim_day=excluded.claim_day,claimed_at=CURRENT_TIMESTAMP
      WHERE daily_stamina_restore.claim_day<>excluded.claim_day
    `).run(g,u,today);
    if(Number(claimed.changes)===0) throw new Error('今天已經使用過免費回體力，請於台北時間 00:00 後再使用');
    db.prepare('UPDATE player_stats SET stamina=?,stamina_day=? WHERE guild_id=? AND user_id=?').run(max,today,g,u);
    db.exec('COMMIT');
    return {before:current,restored:max-current,stamina:max,max};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function staminaCost(g,u,cost) {
  return (effectActive(g,u,'half_stamina_until')||taipeiWeekday()===3)?Math.ceil(cost/2):cost;
}
function consumeStamina(g,u,cost) {
  cost=staminaCost(g,u,cost);
  const current=stamina(g,u);
  if(current<cost) throw new Error(`體力不足，需要 ${cost} 點；目前 ${current}/${staminaMax(g,u)}。請到商城購買食物或飲料恢復`);
  db.prepare('UPDATE player_stats SET stamina=stamina-? WHERE guild_id=? AND user_id=?').run(cost,g,u);
  return current-cost;
}
function buyItem(g,u,itemId,quantity) {
  const item=shopItems[itemId], eventDiscount=(effectActive(g,u,'shop_sale_until')||taipeiWeekday()===5)?0.8:1, discount=Math.max(0.5,eventDiscount-assetShopDiscount(g,u)-petBonus(g,u,'discount')), total=Math.ceil(item.price*quantity*discount);
  db.exec('BEGIN IMMEDIATE');
  try {
    const current=ensureWallet(g,u);
    if(current<total) throw new Error('金幣不足');
    const next=current-total;
    db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,g,u);
    db.prepare('INSERT INTO inventory(guild_id,user_id,item_id,quantity) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity').run(g,u,itemId,quantity);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)').run(g,u,-total,next,'shop',u,`購買 ${item.name} x${quantity}｜金幣直接銷毀`);
    db.exec('COMMIT'); return next;
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
async function triggerRandomEvent(i,g,u) {
  if(Math.random()>=0.15) return;
  const event=Math.floor(Math.random()*6);
  let title,description,color=0xF5B942;
  if(event===0) {
    const before=balance(g,u), found=Math.floor(Math.random()*901)+100, after=changeBalance(g,u,found,'random_event',u,'隨機事件：撿到錢包');
    title='👛 隨機事件：撿到錢包'; description=`你撿到一個錢包，實際獲得 **${fmt(after-before)}**！`;
  } else if(event===1) {
    const fee=Math.min(500,balance(g,u)); changeBalance(g,u,-fee,'event_fee',u,'隨機事件：迷子收保護費');
    title='😎 隨機事件：迷子收保護費'; description=`迷子突然出現並收走 **${fmt(fee)}**。`; color=0xD94A4A;
  } else if(event===2) {
    db.prepare('UPDATE event_effects SET shop_sale_until=? WHERE guild_id=? AND user_id=?').run(Date.now()+600000,g,u);
    title='🏷️ 隨機事件：商城特價'; description='接下來 **10 分鐘商城全面八折**！'; color=0x35C46A;
  } else if(event===3) {
    db.prepare('UPDATE event_effects SET half_stamina_until=? WHERE guild_id=? AND user_id=?').run(Date.now()+600000,g,u);
    title='⚡ 隨機事件：精力充沛'; description='接下來 **10 分鐘體力消耗減半**！'; color=0x35C46A;
  } else if(event===4) {
    const owed=debt(g,u), payment=Math.min(1000,owed,balance(g,u));
    if(payment>0) bankTransfer(g,u,payment,'repay');
    title='🏛️ 隨機事件：銀行催收'; description=payment?`銀行強制收走 **${fmt(payment)}** 償還負債。`:'催收人員查看帳戶後無款可收。'; color=0xD94A4A;
  } else {
    db.prepare('UPDATE event_effects SET double_work_until=? WHERE guild_id=? AND user_id=?').run(Date.now()+600000,g,u);
    title='💼 隨機事件：工作旺季'; description='接下來 **10 分鐘工作收入加倍**！'; color=0x35C46A;
  }
  const eventMessage=await i.followUp({embeds:[new EmbedBuilder().setColor(color).setTitle(title).setDescription(description)]}).catch(()=>null);
  scheduleDiscordMessageDeletion(eventMessage);
}
function scheduleRandomEvent(i,g,u) {
  setTimeout(()=>triggerRandomEvent(i,g,u).catch(error=>console.error(`隨機事件執行失敗 guild=${g} user=${u}:`,error)),5000);
}
function applyHospitalRandomEvent(g,u,{balanceChanger=changeBalance}={}) {
  if(Math.random()>=0.35) return {text:'',image:null};
  const roll=Math.floor(Math.random()*6);
  if(roll===0) {
    const fee=Math.min(1000,balance(g,u)); if(fee) balanceChanger(g,u,-fee,'medical',u,'特殊傳染病疫苗費｜金幣直接銷毀');
    return {text:`\n\n🦠 **住院隨機事件：特殊傳染病！**\n院方要求施打疫苗，支付 **${fmt(fee)}**${fee<1000?'（金庫已被扣至零）':''}。`,image:null};
  }
  if(roll===1) {
    const releaseAt=Date.now()+5*60*1000;
    db.prepare('INSERT INTO hospital_lock(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(g,u,releaseAt,'殭屍病毒封院');
    return {text:'\n\n🧟 **住院隨機事件：殭屍病毒爆發！**\n醫院遭到封鎖，你被困住 **5 分鐘**，期間不能遊戲或工作。',image:null};
  }
  if(roll===2) {
    const fee=Math.min(800,balance(g,u)); if(fee) balanceChanger(g,u,-fee,'medical',u,'被安排入住豪華病房｜金幣直接銷毀');
    return {text:`\n\n🛏️ **住院隨機事件：被安排豪華病房！**\n院方加收病房費 **${fmt(fee)}**。`,image:null};
  }
  if(roll===3) {
    const current=stamina(g,u), lost=Math.min(20,current); if(lost) db.prepare('UPDATE player_stats SET stamina=stamina-? WHERE guild_id=? AND user_id=?').run(lost,g,u);
    const before=balance(g,u), after=balanceChanger(g,u,200,'random_event',u,'被迷子全身檢查');
    return {text:`\n\n🩻 **住院隨機事件：被迷子全身檢查！**\n體力減少 **${lost}** 點，獲得 **${fmt(after-before)}**。`,image:{path:hospitalCheckGif,name:'mizi_check.gif'}};
  }
  if(roll===4) {
    const before=balance(g,u), after=balanceChanger(g,u,500,'random_event',u,'住院保險理賠');
    return {text:`\n\n📄 **住院隨機事件：保險理賠通過！**\n保險公司支付 **${fmt(after-before)}**。`,image:null};
  }
  const max=staminaMax(g,u), before=stamina(g,u), restored=Math.min(20,max-before); if(restored) db.prepare('UPDATE player_stats SET stamina=stamina+? WHERE guild_id=? AND user_id=?').run(restored,g,u);
  return {text:`\n\n💉 **住院隨機事件：護士特別照顧！**\n恢復 **${restored}** 點體力，目前 ${before+restored}/${max}。`,image:null};
}
function useItem(g,u,itemId,quantity) {
  const item=shopItems[itemId], current=stamina(g,u);
  const owned=db.prepare('SELECT quantity FROM inventory WHERE guild_id=? AND user_id=? AND item_id=?').get(g,u,itemId)?.quantity||0;
  if(owned<quantity) throw new Error(`背包數量不足，目前只有 ${owned} 個`);
  if(item.maxBonus) {
    if(quantity!==1) throw new Error('女僕拍立得每次只能使用 1 張');
    const today=taipeiDay(), existing=staminaMax(g,u)-BASE_STAMINA;
    if(existing>=item.maxBonus) throw new Error('今天已經啟用過女僕拍立得效果');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE inventory SET quantity=quantity-1 WHERE guild_id=? AND user_id=? AND item_id=?').run(g,u,itemId);
      db.prepare('INSERT INTO stamina_bonus(guild_id,user_id,bonus_day,bonus) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET bonus_day=excluded.bonus_day,bonus=excluded.bonus').run(g,u,today,item.maxBonus);
      db.exec('COMMIT'); return {restored:0,stamina:current,max:BASE_STAMINA+item.maxBonus,special:item.flavor};
    } catch(e) { db.exec('ROLLBACK'); throw e; }
  }
  const max=staminaMax(g,u);
  if(current>=max) throw new Error('目前體力已滿，不需要使用');
  if(item.fullRestore&&quantity!==1) throw new Error(`${item.name} 每次只能使用 1 份`);
  const restored=item.fullRestore?max-current:Math.min(max-current,item.stamina*quantity);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE inventory SET quantity=quantity-? WHERE guild_id=? AND user_id=? AND item_id=?').run(quantity,g,u,itemId);
    db.prepare('UPDATE player_stats SET stamina=stamina+? WHERE guild_id=? AND user_id=?').run(restored,g,u);
    db.exec('COMMIT'); return {restored,stamina:current+restored,max};
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
function validBet(g, u, bet) {
  if (!Number.isFinite(bet) || bet < MIN_BET) throw new Error(`下注至少需要 ${MIN_BET.toLocaleString()} 金幣`);
  if (balance(g, u) < bet) throw new Error('金幣不足');
}
function resolveAllInBet(g,u) {
  const fullBalance=balance(g,u);
  if(!Number.isSafeInteger(fullBalance)||fullBalance<1) throw new Error('目前沒有可供歐印的有效金幣');
  return fullBalance;
}
function resolveBet(i,g,u) {
  const allIn=i.options.getBoolean('歐印')===true;
  const entered=i.options.getInteger('下注');
  if(allIn&&entered!==null) throw new Error('「下注」與「歐印」只能選擇其中一種');
  if(!allIn&&entered===null) throw new Error('請輸入「下注」金額，或將「歐印」設為是');
  const bet=allIn?resolveAllInBet(g,u):entered;
  validBet(g,u,bet);
  return bet;
}
const miniGameCatalog=[
  {id:'claw',command:'夾娃娃機',label:'互動夾娃娃機',emoji:'🕹️',description:'操作落爪夾取車輛、房產、槍枝或彈藥',setup:'direct'},
  {id:'target_shooting',command:'打靶',label:'靶場打靶',emoji:'🎯',description:'先選擇自己的槍枝，再挑戰靶心',setup:'direct'},
  {id:'jenga',command:'抽積木',label:'抽積木',emoji:'🧱',description:'抽出積木後選擇繼續冒險或收手',setup:'bet'},
  {id:'highlow',command:'比大小',label:'比大小',emoji:'🃏',description:'與莊家各抽一張牌',setup:'bet'},
  {id:'dragon',command:'射龍門',label:'射龍門',emoji:'🚪',description:'第三張牌射進兩張門牌之間',setup:'bet'},
  {id:'horse',command:'賽馬',label:'賽馬',emoji:'🏇',description:'選擇 1～4 號馬觀看競賽',setup:'horse'},
  {id:'race',command:'競速',label:'車輛競速',emoji:'🏁',description:'使用自己的汽車或機車參賽',setup:'bet'},
  {id:'pet_race',command:'寵物競賽',label:'寵物競賽',emoji:'🐾',description:'派出自己的寵物參加障礙賽',setup:'bet'},
  {id:'race_pvp',command:'競速pvp',label:'競速 PVP',emoji:'⚔️',description:'指定玩家進行車輛競速對決',setup:'pvp'},
  {id:'pet_race_pvp',command:'寵物競速pvp',label:'寵物競速 PVP',emoji:'🐕',description:'指定玩家進行寵物障礙對決',setup:'pvp'},
  {id:'liar_dice',command:'骰盅吹牛',label:'骰盅吹牛 PVP',emoji:'🎲',description:'秘密看骰、喊骰與抓吹牛',setup:'pvp'},
  {id:'big2',command:'大老二',label:'大老二',emoji:'🃏',description:'從 13 張牌挑戰最高五張牌型',setup:'bet'},
  {id:'slots',command:'角子機',label:'角子機',emoji:'🎰',description:'轉動三軸圖案取得倍數派彩',setup:'bet'},
  {id:'wheel',command:'幸運輪盤',label:'幸運輪盤',emoji:'🎡',description:'每日 5 次免費，最多轉 25 次',setup:'direct'},
  {id:'lottery',command:'大樂透',label:'大樂透',emoji:'🎱',description:'選擇 1～49 的幸運號碼',setup:'lottery'},
  {id:'bingo',command:'賓果',label:'賓果',emoji:'🔢',description:'自選九宮格號碼進行開獎',setup:'bingo'},
  {id:'scratch',command:'刮刮樂',label:'刮刮樂',emoji:'🪙',description:'親手刮開三個圖案試手氣',setup:'bet'},
  {id:'mahjong',command:'麻將',label:'台式 16 張麻將',emoji:'🀄',description:'開啟網頁麻將牌桌',setup:'direct'},
  {id:'duel',command:'決鬥',label:'PvP 輪盤決鬥',emoji:'🔫',description:'指定玩家進行虛構槍械決鬥',setup:'pvp'}
];
function miniGameLauncherEmbed() {
  return new EmbedBuilder().setColor(0x9C27B0).setTitle('🎮 小遊戲大廳').setDescription(`🚀 **熱門快速入口：射龍門、賽馬、賓果**。直接按下方按鈕，就能開啟該局的下注、選馬或九宮格設定。\n\n所有 **19 款遊戲**仍整合在選單中；選擇其他遊戲後，機器人會接著開啟下注、號碼或對手設定。\n\n🕹️ **互動網站：夾娃娃機**\n每局 25,000 金幣與 5 體力，親自控制左右位置並落爪；機台內會出現車輛、房產、各式槍枝與彈藥，成功後直接送入資產庫。\n\n🎯 **靶場打靶**\n開始前可從自己的武器庫選擇槍枝；槍枝的精準加成會提高命中率。靶場不消耗彈藥，每次消耗 8 體力、完成後冷卻 10 分鐘，命中靶心最高可獲得 **6,000 金幣**。\n\n🧱 **圖片版網頁遊戲：堆積木**\n完成下注後會取得專屬網站連結；網站會以圖片呈現穩定、搖晃及倒塌的積木塔。每回合從左、中、右三塊積木中選一塊，成功後可安全收手或繼續挑戰。完成六次的基礎派彩為 **4.4 倍**，高風險積木成功時還會累加額外倍率。\n\n下注欄可輸入金額，想投入全部金幣時輸入「**歐印**」。\n\n個別遊戲舊指令已移除；工作與搶劫請使用 \`/賺錢\`、\`/團隊搶銀行\`。`);
}
const featuredMiniGameIds=['dragon','horse','bingo'];
function miniGameFeaturedRow(ownerId) {
  return new ActionRowBuilder().addComponents(
    featuredMiniGameIds.map(id=>{
      const game=miniGameCatalog.find(entry=>entry.id===id);
      return new ButtonBuilder().setCustomId(`mini_game_feature:${ownerId}:${game.id}`).setLabel(game.label).setEmoji(game.emoji).setStyle(ButtonStyle.Primary);
    })
  );
}
function miniGameMenuRow(ownerId) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`mini_game_select:${ownerId}`).setPlaceholder('選擇要遊玩的遊戲').addOptions(
      miniGameCatalog.map(game=>({label:game.label,description:game.description,value:game.id,emoji:game.emoji}))
    )
  );
}
function miniGameSetupModal(ownerId,game) {
  const modal=new ModalBuilder().setCustomId(`mini_game_setup:${ownerId}:${game.id}`).setTitle(`${game.emoji} ${game.label}｜遊戲設定`);
  const rows=[];
  if(game.setup!=='direct') {
    rows.push(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('bet').setLabel(`下注金額（最低 ${fmt(MIN_BET)}）`).setPlaceholder('例如：1000；投入全部金幣請輸入「歐印」').setStyle(TextInputStyle.Short).setRequired(true)
    ));
  }
  if(game.setup==='pvp') {
    rows.push(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('opponent').setLabel('對手 Discord ID 或提及').setPlaceholder('例如：123456789012345678 或 @玩家').setStyle(TextInputStyle.Short).setRequired(true)
    ));
  } else if(game.setup==='horse') {
    rows.push(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('horse').setLabel('選擇馬匹（1～4）').setPlaceholder('輸入 1、2、3 或 4').setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(1).setRequired(true)
    ));
  } else if(game.setup==='lottery') {
    rows.push(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('lucky_number').setLabel('幸運號碼（1～49）').setPlaceholder('輸入一個 1～49 的整數').setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(2).setRequired(true)
    ));
  } else if(game.setup==='bingo') {
    rows.push(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('bingo_numbers').setLabel('九個不重複號碼（1～25）').setPlaceholder('例如：1 3 5 7 9 11 13 15 17').setStyle(TextInputStyle.Paragraph).setMinLength(17).setMaxLength(40).setRequired(true)
    ));
  }
  return modal.addComponents(...rows);
}
function miniGameProxyInteraction(source,commandName,values={}) {
  const read=(name,required=false)=>{
    const value=Object.prototype.hasOwnProperty.call(values,name)?values[name]:null;
    if(required&&(value===null||value===undefined)) throw new Error(`缺少「${name}」設定`);
    return value??null;
  };
  const options={
    getInteger:(name,required=false)=>read(name,required),
    getBoolean:(name,required=false)=>read(name,required),
    getString:(name,required=false)=>read(name,required),
    getUser:(name,required=false)=>read(name,required),
    getSubcommand:()=>null,
    getSubcommandGroup:()=>null
  };
  const falseInteractionTypes=new Set(['isAutocomplete','isButton','isStringSelectMenu','isUserSelectMenu','isRoleSelectMenu','isMentionableSelectMenu','isChannelSelectMenu','isModalSubmit']);
  return new Proxy(source,{get(target,property){
    if(property==='commandName') return commandName;
    if(property==='options') return options;
    if(property==='isChatInputCommand') return ()=>true;
    if(falseInteractionTypes.has(property)) return ()=>false;
    const value=Reflect.get(target,property,target);
    return typeof value==='function'?value.bind(target):value;
  }});
}
function miniGameBetValues(rawValue) {
  const raw=String(rawValue||'').trim();
  if(['歐印','all','allin','all-in','全部'].includes(raw.toLowerCase())) return {下注:null,歐印:true};
  const normalized=raw.replace(/[,，\s]/g,'');
  if(!/^\d+$/.test(normalized)) throw new Error('下注請輸入正整數，或輸入「歐印」');
  const bet=Number(normalized);
  if(!Number.isSafeInteger(bet)||bet<MIN_BET) throw new Error(`下注至少需要 ${fmt(MIN_BET)} 金幣`);
  return {下注:bet,歐印:false};
}
const TARGET_SHOOTING_STAMINA_COST=8;
const TARGET_SHOOTING_COOLDOWN_MS=10*60*1000;
function targetShootingWeaponEntries(g,u) {
  const unique=new Map();
  for(const weapon of Object.values(heistWeapons)) {
    if(unique.has(weapon.assetId)||assetQuantity(g,u,weapon.assetId)<1) continue;
    unique.set(weapon.assetId,{weaponId:weapon.assetId,name:weapon.name,precision:weapon.police,owned:true});
  }
  const owned=[...unique.values()].sort((a,b)=>b.precision-a.precision||a.name.localeCompare(b.name,'zh-Hant')).slice(0,24);
  return [{weaponId:'range_pistol',name:'🏷️ 靶場借用手槍',precision:1,owned:false},...owned];
}
function targetShootingAccuracy(weapon) {
  return Math.min(93,42+Math.max(1,Number(weapon?.precision)||1)*5);
}
const targetShootingProfiles=[
  {name:'慢速靶',emoji:'🟢',accuracyBonus:10,rewardMultiplier:0.75},
  {name:'標準靶',emoji:'🟡',accuracyBonus:0,rewardMultiplier:1},
  {name:'快速靶',emoji:'🔴',accuracyBonus:-10,rewardMultiplier:1.25}
];
function targetShootingTargets(random=Math.random) {
  const targets=[...targetShootingProfiles];
  for(let index=targets.length-1;index>0;index--) {
    const swap=Math.floor(Math.min(0.9999999999999999,Math.max(0,Number(random())||0))*(index+1));
    [targets[index],targets[swap]]=[targets[swap],targets[index]];
  }
  return targets.map((target,index)=>({...target,index}));
}
function targetShootingResult(accuracy,random=Math.random,rewardMultiplier=1) {
  const normalized=Math.min(0.9999999999999999,Math.max(0,Number(random())||0)),hitChance=Math.min(0.93,Math.max(0.01,Number(accuracy)||0)/100);
  if(normalized>=hitChance) return {hit:false,ring:'脫靶',score:0,reward:0};
  const precision=normalized/hitChance;
  const payout=(ring,score,baseReward)=>({hit:true,ring,score,reward:Math.floor(baseReward*Math.max(0,Number(rewardMultiplier)||0))});
  if(precision<0.12) return payout('紅心靶',10,1600);
  if(precision<0.32) return payout('內圈',8,1100);
  if(precision<0.62) return payout('中圈',5,700);
  return payout('外圈',3,400);
}
function targetShootingCooldownRemaining(g,u,now=Date.now()) {
  const last=db.prepare('SELECT last_played_at FROM target_shooting_records WHERE guild_id=? AND user_id=?').get(g,u)?.last_played_at||0;
  return Math.max(0,last+TARGET_SHOOTING_COOLDOWN_MS-now);
}
function targetShootingCooldownText(milliseconds) {
  const seconds=Math.ceil(Math.max(0,milliseconds)/1000);
  return `${Math.floor(seconds/60)} 分 ${seconds%60} 秒`;
}
function createTargetShootingSession(g,u) {
  const token=Math.random().toString(36).slice(2,10),weapons=targetShootingWeaponEntries(g,u);
  const session={token,guildId:g,userId:u,weapons,weaponId:weapons[0].weaponId,started:false,resolved:false,round:0,totalReward:0,totalScore:0,shots:[],targets:[]};
  targetShootingSessions.set(token,session);
  setTimeout(()=>{if(targetShootingSessions.get(token)===session) targetShootingSessions.delete(token);},5*60*1000);
  return session;
}
function targetShootingSelectedWeapon(session) {
  return session.weapons.find(weapon=>weapon.weaponId===session.weaponId)||session.weapons[0];
}
function targetShootingEmbed(session,notice='選擇槍枝後開始本次靶場訓練。') {
  const weapon=targetShootingSelectedWeapon(session),accuracy=targetShootingAccuracy(weapon);
  return new EmbedBuilder().setColor(0xE67E22).setTitle('🎯 靶場打靶｜槍枝選擇')
    .setDescription(`${notice}\n\n目前槍枝：**${weapon.name}**${weapon.owned?'':'（靶場提供）'}\n基礎命中率：**${accuracy}%**\n\n進入靶位後共有 **3 發互動射擊**：每發從左、中、右三個目標中選擇。\n🟢 慢速靶命中率 +10%，獎勵 ×0.75\n🟡 標準靶無修正，獎勵 ×1\n🔴 快速靶命中率 -10%，獎勵 ×1.25\n\n消耗體力：**${TARGET_SHOOTING_STAMINA_COST}**｜全場最高獎勵：**6,000 金幣**\n靶場訓練不消耗彈藥，完成後冷卻 **10 分鐘**。`)
    .setFooter({text:'只能選擇自己持有的槍枝；每一發都要親自選擇目標。'});
}
function targetShootingRows(session) {
  const selected=targetShootingSelectedWeapon(session);
  const menu=new StringSelectMenuBuilder().setCustomId(`target_shooting_weapon:${session.token}`).setPlaceholder('選擇本次靶場使用的槍枝').addOptions(
    session.weapons.map(weapon=>({label:weapon.name.slice(0,100),value:weapon.weaponId,description:`預估命中率 ${targetShootingAccuracy(weapon)}%${weapon.owned?'｜自有武器':'｜免費借用'}`,default:weapon.weaponId===selected.weaponId}))
  );
  return [new ActionRowBuilder().addComponents(menu),new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`target_shooting_start:${session.token}`).setLabel('進入靶位').setEmoji('🎯').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`target_shooting_cancel:${session.token}`).setLabel('取消').setEmoji('✖️').setStyle(ButtonStyle.Secondary)
  )];
}
function targetShootingAimEmbed(session,notice='選擇本發要射擊的目標。') {
  const weapon=targetShootingSelectedWeapon(session),baseAccuracy=targetShootingAccuracy(weapon),shotLog=session.shots.length
    ?session.shots.map((shot,index)=>`第 ${index+1} 發：${shot.target.emoji} ${shot.target.name}｜${shot.result.ring} ${shot.result.score} 環｜${fmt(shot.result.reward)} 金幣`).join('\n')
    :'尚未射擊';
  const targetText=session.targets.map((target,index)=>`${['左','中','右'][index]}：${target.emoji} **${target.name}**｜命中率 ${target.accuracyBonus>=0?'+':''}${target.accuracyBonus}%｜獎勵 ×${target.rewardMultiplier}`).join('\n');
  return new EmbedBuilder().setColor(0xD35400).setTitle(`🎯 靶場打靶｜第 ${session.round+1}／3 發`)
    .setDescription(`${notice}\n\n使用槍枝：**${weapon.name}**\n基礎命中率：**${baseAccuracy}%**\n\n**本發目標**\n${targetText}\n\n**目前成績**\n${shotLog}\n累積環數：**${session.totalScore}**｜暫計獎勵：**${fmt(session.totalReward)} 金幣**`)
    .setFooter({text:'每次選擇目標後會立刻射擊；完成第 3 發自動結算。'});
}
function targetShootingAimRows(session) {
  return [new ActionRowBuilder().addComponents(session.targets.map((target,index)=>
    new ButtonBuilder().setCustomId(`target_shooting_aim:${session.token}:${session.round}:${index}`).setLabel(`${['左','中','右'][index]}｜${target.name} ×${target.rewardMultiplier}`).setEmoji(target.emoji).setStyle(index===1?ButtonStyle.Primary:index===2?ButtonStyle.Danger:ButtonStyle.Success)
  ))];
}
const jengaPayoutMultipliers=[1.1,1.3,1.65,2.2,3,4.4];
const jengaRiskProfiles=[
  {name:'鬆動',emoji:'🟢',base:0.12,bonus:0,style:ButtonStyle.Success},
  {name:'普通',emoji:'🟡',base:0.20,bonus:0.10,style:ButtonStyle.Primary},
  {name:'緊實',emoji:'🔴',base:0.30,bonus:0.25,style:ButtonStyle.Danger}
];
function jengaRoundBlocks(pulls) {
  const profiles=[...jengaRiskProfiles];
  for(let index=profiles.length-1;index>0;index--) {
    const swap=Math.floor(Math.random()*(index+1));
    [profiles[index],profiles[swap]]=[profiles[swap],profiles[index]];
  }
  return profiles.map(profile=>({...profile,risk:Math.min(0.75,profile.base+pulls*0.04)}));
}
function jengaCurrentMultiplier(session) {
  if(!session.pulls) return 0;
  return Number((jengaPayoutMultipliers[session.pulls-1]+session.riskBonus).toFixed(2));
}
function jengaTowerText(pulls,collapsed=false) {
  if(collapsed) return '```\n       [██]\n [██]        [██]\n      [██]\n[██]     [██]\n    [██]        [██]\n```';
  const rows=[];
  for(let row=0;row<7;row++) {
    const levelFromBottom=6-row;
    const removed=levelFromBottom<pulls;
    const missing=(levelFromBottom+pulls)%3;
    const blocks=[0,1,2].map(index=>removed&&index===missing?'[  ]':'[██]').join('');
    rows.push(`${row%2?'  ':''}${blocks}`);
  }
  return `\`\`\`\n${rows.join('\n')}\n\`\`\``;
}
function jengaGameEmbed(session,message='選擇一塊積木開始挑戰。') {
  const nextPull=session.pulls+1,currentMultiplier=jengaCurrentMultiplier(session);
  const riskText=session.blocks.map((block,index)=>`${['左','中','右'][index]}：${block.emoji} **${block.name} ${(block.risk*100).toFixed(0)}%**${block.bonus?`｜成功額外 +${block.bonus} 倍`:''}`).join('\n');
  return new EmbedBuilder().setColor(0xC47A32).setTitle('🧱 抽積木｜高塔挑戰').setDescription(`${jengaTowerText(session.pulls)}\n${message}\n\n目前完成：**${session.pulls}／6 次**\n${session.pulls?`現在收手：**${currentMultiplier} 倍｜${fmt(Math.floor(session.bet*currentMultiplier))} 金幣**\n`:''}第 ${nextPull} 次風險：\n${riskText}\n\n下注：**${fmt(session.bet)}**｜每塊積木的倒塌率會隨高塔不穩定而增加。`);
}
function jengaGameRows(token,session) {
  const pullRow=new ActionRowBuilder().addComponents(session.blocks.map((block,index)=>
    new ButtonBuilder().setCustomId(`jenga_pull:${token}:${index}`).setLabel(`${['左側','中間','右側'][index]}｜${block.name} ${(block.risk*100).toFixed(0)}%${block.bonus?`｜+${block.bonus}x`:''}`).setEmoji(block.emoji).setStyle(block.style)
  ));
  const cashMultiplier=jengaCurrentMultiplier(session);
  const cashRow=new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`jenga_cash:${token}`).setLabel(session.pulls?`收手領取 ${cashMultiplier} 倍`:'至少成功抽出一塊才能收手').setEmoji('💰').setStyle(ButtonStyle.Success).setDisabled(session.pulls<1)
  );
  return [pullRow,cashRow];
}
function jengaSettlementEmbed(session,settlement,{collapsed=false,completed=false}={}) {
  const multiplier=jengaCurrentMultiplier(session);
  const dogText=settlement.dog?'\n\n🐕 **博美犬叼走了本局獲利，只留下你的下注本金！**':'';
  const result=collapsed
    ? `💥 你抽動積木的瞬間，高塔失去平衡並倒塌！\n\n本局損失：**${fmt(session.bet)} 金幣**`
    : `${completed?'🏆 連續六次成功，完成最高難度！':'💰 你決定見好就收，安全帶走獎金！'}\n\n完成：**${session.pulls} 次**｜本局倍率：**${multiplier} 倍**\n本局獲得：**${fmt(settlement.credited)} 金幣**${dogText}${titleLuckNotice(settlement)}`;
  return new EmbedBuilder().setColor(collapsed?0xD94A4A:completed?0xFFD700:0x35C46A).setTitle(collapsed?'🧱 抽積木｜高塔倒塌':'🧱 抽積木｜挑戰結算').setDescription(`${jengaTowerText(session.pulls,collapsed)}\n${result}\n\n金庫：**${fmt(balance(session.guildId,session.userId))}**`);
}
function jailRemaining(g, u) {
  const row=db.prepare('SELECT release_at FROM jail WHERE guild_id=? AND user_id=?').get(g,u);
  if(!row) return 0;
  const remaining=row.release_at-Date.now();
  if(remaining<=0) {
    db.prepare('DELETE FROM jail WHERE guild_id=? AND user_id=?').run(g,u);
    return 0;
  }
  return remaining;
}
function hospitalRemaining(g,u) {
  const row=db.prepare('SELECT release_at FROM hospital_lock WHERE guild_id=? AND user_id=?').get(g,u);
  if(!row) return 0;
  const remaining=row.release_at-Date.now();
  if(remaining<=0) {
    db.prepare('DELETE FROM hospital_lock WHERE guild_id=? AND user_id=?').run(g,u);
    return 0;
  }
  return remaining;
}
function legalWorkCount(g,u,increment=false) {
  const today=taipeiDay();
  db.prepare('INSERT OR IGNORE INTO daily_work(guild_id,user_id,work_day,count) VALUES(?,?,?,0)').run(g,u,today);
  const row=db.prepare('SELECT work_day,count FROM daily_work WHERE guild_id=? AND user_id=?').get(g,u);
  if(row.work_day!==today) db.prepare('UPDATE daily_work SET work_day=?,count=0 WHERE guild_id=? AND user_id=?').run(today,g,u);
  if(increment) db.prepare('UPDATE daily_work SET count=count+1 WHERE guild_id=? AND user_id=?').run(g,u);
  return (row.work_day===today?row.count:0)+(increment?1:0);
}
function jailText(ms) {
  const total=Math.ceil(ms/1000), minutes=Math.floor(total/60), seconds=total%60;
  return `${minutes} 分 ${seconds} 秒`;
}
function releaseFromJail(g,u) {
  db.prepare('DELETE FROM jail WHERE guild_id=? AND user_id=?').run(g,u);
  db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(g,u);
  db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(g,u);
}
const fmt = n => `🪙 ${n.toLocaleString()}`;
function vehicleModLabels(g,u,assetId,pending=null) {
  const selections=vehicleModSelections(g,u,assetId,pending),labels={};
  for(const [category,optionId] of Object.entries(selections)) labels[category]=vehicleModOptionName(assetId,category,optionId);
  return labels;
}
function vehicleModCost(g,u,assetId,category,optionId) {
  const definition=vehicleModCatalog[category],option=vehicleModOption(category,optionId);
  if(!definition||!option) return 0;
  const current=vehicleMods(g,u,assetId),currentOption=vehicleModOption(category,current[definition.column])||{price:0};
  return category==='engine'||category==='suspension'?Math.max(0,option.price-currentOption.price):option.price;
}
function vehicleModEmbed(g,u,assetId,notice='',pending=null) {
  const asset=assetCatalog[assetId],mods=vehicleMods(g,u,assetId),labels=vehicleModLabels(g,u,assetId,pending),stats=vehicleModRatings(g,u,assetId,pending),performance=vehicleModPerformance(g,u,assetId,pending),previewing=!!pending;
  const stars=value=>`${'★'.repeat(value)}${'☆'.repeat(5-value)}`;
  return new EmbedBuilder().setColor(previewing?0xF5B942:0x7C4DFF).setTitle(`🔧 改裝工坊｜${asset.name}${previewing?'｜預覽中':''}`).setDescription(`${notice?`${notice}\n\n`:''}**${previewing?'預覽外觀（尚未保存）':'目前外觀'}**\n🎨 烤漆：${labels.paint}\n🛞 輪框：${labels.wheels}\n🪽 尾翼：${labels.spoiler}\n🏁 寬體：${labels.widebody}\n\n**${previewing?'預覽性能':'性能改裝'}**\n⚙️ 引擎：${labels.engine}\n🔩 懸吊：${labels.suspension}\n\n**綜合性能**\n速度：${stars(stats.speed)}\n加速：${stars(stats.acceleration)}\n操控：${stars(stats.handling)}\n競速能力：**+${performance.race.toFixed(2)}**｜搶劫逃脫：**+${performance.heist}%**\n累積改裝費：**${fmt(mods.total_spent||0)}**｜金庫：**${fmt(balance(g,u))}**\n\n選擇零件後會先合成預覽圖片並顯示價格；只有按下「確認安裝」才會扣款與保存。升級引擎與懸吊只收取等級價差。`);
}
function vehicleModCategoryRow(token,selected=null) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`vehicle_mod_category:${token}`).setPlaceholder('選擇改裝分類').addOptions(
    Object.entries(vehicleModCatalog).filter(([,definition])=>Object.keys(definition.options).length>1).map(([value,definition])=>({label:definition.label,emoji:definition.emoji,value,default:value===selected}))
  ));
}
function vehicleModVehicleRow(token,g,u,selected=null) {
  const options=ownedVisualModVehicles(g,u).slice(0,25).map(row=>{
    const asset=assetCatalog[row.asset_id];
    return {
      label:asset.name.replace(/^[^A-Za-z0-9\u3400-\u9FFF]+/u,'').slice(0,100),
      description:`${asset.rarity||'一般'}｜已完成圖片改裝素材`.slice(0,100),
      value:row.asset_id,
      default:row.asset_id===selected
    };
  });
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`vehicle_mod_vehicle:${token}`).setPlaceholder('選擇要改裝的車輛').addOptions(options)
  );
}
function vehicleModOptionRow(token,g,u,assetId,category,pending=null) {
  const definition=vehicleModCatalog[category],current=pending?.category===category?pending.optionId:vehicleMods(g,u,assetId)[definition.column];
  const selections=vehicleModSelections(g,u,assetId,pending);
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`vehicle_mod_option:${token}:${category}`).setPlaceholder(`選擇${definition.label}`).addOptions(
    Object.entries(definition.options).filter(([value])=>{
      if(!vehicleExteriorModCategories.has(category)||value===current) return true;
      return vehicleVisualConfigSupported(assetId,{...selections,[category]:value});
    }).map(([value,option])=>{
      const cost=vehicleModCost(g,u,assetId,category,value),effect=[];
      const visualAvailable=!vehicleExteriorModCategories.has(category)||vehicleVisualConfigSupported(assetId,{...selections,[category]:value});
      if(option.race) effect.push(`競速 +${option.race}`);
      if(option.heist) effect.push(`逃脫 +${option.heist}%`);
      return {label:`${vehicleModOptionName(assetId,category,value)}${visualAvailable?'':'（素材待補）'}`.slice(0,100),description:`${cost?fmt(cost):'免費'}${effect.length?`｜${effect.join('、')}`:''}`.slice(0,100),value,default:value===current};
    })
  ));
}
function vehicleModComponents(token,session) {
  const rows=[vehicleModCategoryRow(token,session.category)];
  if(session.category) rows.push(vehicleModOptionRow(token,session.guildId,session.userId,session.assetId,session.category,session.pending));
  if(session.pending) rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`vehicle_mod_confirm:${token}`).setLabel('確認預覽並安裝').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`vehicle_mod_cancel:${token}`).setLabel('取消預覽').setEmoji('❌').setStyle(ButtonStyle.Danger)
  ));
  rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`vehicle_mod_done:${token}`).setLabel('完成改裝').setEmoji('🏁').setStyle(ButtonStyle.Primary).setDisabled(!!session.pending)));
  const webUrl=vehicleActivityUrl(session.guildId,session.userId,session.assetId);
  if(webUrl&&rows.length<5) rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setURL(webUrl).setLabel('開啟網頁改裝').setEmoji('🌐').setStyle(ButtonStyle.Link)));
  return rows;
}
function vehicleModOpenButton(userId,assetId) {
  return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`vehicle_mod_open:${userId}:${assetId}`).setLabel('改裝這輛車').setEmoji('🔧').setStyle(ButtonStyle.Primary));
}
const VEHICLE_MOD_TUTORIAL_ID='vehicle_mod_preview_v1';
function vehicleModTutorialEmbed() {
  return new EmbedBuilder()
    .setColor(0xF5B942)
    .setTitle('📘 首次改裝玩法說明')
    .setDescription('歡迎來到改裝工坊！這份說明只會在你第一次進入時顯示。')
    .addFields(
      {name:'1｜選擇分類與零件',value:'依序選擇烤漆、輪框、尾翼、寬體、引擎或懸吊。'},
      {name:'2｜先看預覽，不會扣款',value:'選擇零件後會先合成圖片並顯示價格；此時尚未安裝，也不會扣除金幣。'},
      {name:'3｜確認後才安裝',value:'滿意後按下「確認預覽並安裝」才會扣款與保存；按「取消預覽」則不扣款。'},
      {name:'4｜結束改裝',value:'沒有待確認的零件時，按下「完成改裝」即可關閉操作按鈕。'}
    );
}
function takeVehicleModTutorial(g,u) {
  const seen=db.prepare('SELECT 1 FROM player_tutorials WHERE guild_id=? AND user_id=? AND tutorial_id=?').get(g,u,VEHICLE_MOD_TUTORIAL_ID);
  if(seen) return null;
  db.prepare('INSERT OR IGNORE INTO player_tutorials (guild_id,user_id,tutorial_id) VALUES (?,?,?)').run(g,u,VEHICLE_MOD_TUTORIAL_ID);
  return vehicleModTutorialEmbed();
}
function includeVehicleModTutorial(payload,g,u) {
  const tutorial=takeVehicleModTutorial(g,u);
  if(tutorial) payload.embeds=[tutorial,...(payload.embeds||[])];
  return payload;
}
async function renderVehicleModImage(g,u,assetId,pending=null) {
  const asset=assetCatalog[assetId],image=asset?.image||asset?.images?.[0];
  if(!image) throw new Error('這輛車尚未配置底圖');
  const base=assetPath(image);
  if(!existsSync(base)) throw new Error('找不到這輛車的底圖檔案');
  const selections=vehicleModSelections(g,u,assetId,pending),labels=vehicleModLabels(g,u,assetId,pending),stats=vehicleModRatings(g,u,assetId,pending);
  const config={asset_name:asset.name,labels,stats,...selections};
  const output=resolve(process.cwd(),'data','renders',`${randomUUID()}.png`);
  mkdirSync(resolve(process.cwd(),'data','renders'),{recursive:true});
  await execFileAsync('python3',[resolve(process.cwd(),'scripts','render_car.py'),'--base',base,'--layers',resolve(process.cwd(),'assets','mod_layers',assetId),'--output',output,'--config',JSON.stringify(config)],{timeout:15000,maxBuffer:1024*1024});
  return output;
}
async function vehicleModPayload(g,u,assetId,notice='',pending=null) {
  const embed=vehicleModEmbed(g,u,assetId,notice,pending);
  try {
    const path=await renderVehicleModImage(g,u,assetId,pending),name=`modified_${assetId}.png`;
    embed.setImage(`attachment://${name}`);
    return {embeds:[embed],files:[new AttachmentBuilder(path,{name})]};
  } catch(error) {
    console.error('Vehicle mod render failed:',error);
    embed.setFooter({text:`圖片合成暫時失敗：${error.message}`});
    return {embeds:[embed]};
  }
}
async function vehicleGaragePayload(embed,g,u,assetId,asset) {
  try {
    const path=await renderVehicleModImage(g,u,assetId),name=`garage_${assetId}.png`;
    embed.setImage(`attachment://${name}`);
    return {embeds:[embed],files:[new AttachmentBuilder(path,{name})]};
  } catch(error) {
    console.error('Garage vehicle render failed:',error);
    embed.setFooter({text:`改裝車圖片暫時合成失敗，已顯示原始車圖：${error.message}`});
    return assetMediaPayload(embed,assetId,asset);
  }
}
const suitIcon = ['♣️','♦️','♥️','♠️'];
const rankName = ['3','4','5','6','7','8','9','10','J','Q','K','A','2'];
const drawCard = () => { const n = Math.floor(Math.random()*52); return { rank: Math.floor(n/4), suit:n%4, value:Math.floor(n/4)*4+n%4 }; };
const cardText = c => `${suitIcon[c.suit]}${rankName[c.rank]}`;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const SHORT_MESSAGE_DELETE_DELAY=60*1000;
const JAIL_RESULT_DELETE_DELAY=2*60*1000;
function scheduleInteractionReplyDeletion(interaction,delay=SHORT_MESSAGE_DELETE_DELAY) {
  setTimeout(()=>interaction.deleteReply().catch(()=>{}),delay);
}
function scheduleDiscordMessageDeletion(message,delay=SHORT_MESSAGE_DELETE_DELAY) {
  if(message?.delete) setTimeout(()=>message.delete().catch(()=>{}),delay);
}
const raceVehicleCategories=new Set(['汽車','機車']);
const raceRarityBonus={普通:0,稀有:0.8,史詩:1.8,傳說:3.2,傳說隱藏:4.2};
const raceScenes=[
  {id:'street',name:'街頭賽',emoji:'🌃',color:0x7C4DFF,image:'racing/street_race.jpg',fileName:'race_street.jpg',description:'霓虹街道、高速直線與密集車流交錯，爆發加速更容易拉開差距。'},
  {id:'mountain',name:'山道賽',emoji:'⛰️',color:0x2E7D32,image:'racing/mountain_race.jpg',fileName:'race_mountain.jpg',description:'濕滑山路與連續髮夾彎考驗穩定性，任何失誤都可能被對手反超。'},
  {id:'drift',name:'甩尾競速',emoji:'💨',color:0xE91E63,image:'racing/drift_race.jpg',fileName:'race_drift.jpg',description:'以高速甩尾累積速度與聲勢，漂亮的連續動作有機會帶來巨大推進。'}
];
function raceChoices(g,u,type) {
  if(type==='vehicle') return assetsOf(g,u).filter(row=>raceVehicleCategories.has(assetCatalog[row.asset_id]?.category)).map(row=>({id:row.asset_id,name:assetCatalog[row.asset_id]?.name||row.asset_id,quantity:row.quantity}));
  return ownedPets(g,u).map(row=>({id:row.petId,name:petDisplayName(row.petId,row.nickname),happiness:row.happiness??100}));
}
function raceChoiceInfo(g,u,type,id) {
  if(type==='vehicle') {
    const asset=assetCatalog[id];
    if(!asset||!raceVehicleCategories.has(asset.category)) return null;
    return assetsOf(g,u).some(row=>row.asset_id===id&&row.quantity>0)?{id,name:asset.name,asset}:null;
  }
  const pet=ownedPets(g,u).find(row=>row.petId===id);
  return pet?{id,name:petDisplayName(pet.petId,pet.nickname),pet}:null;
}
function raceSelectionEmbed(session) {
  const selected=session.selectedId?raceChoiceInfo(session.guildId,session.userId,session.type,session.selectedId):null;
  let detail='請先從下拉選單挑選參賽者，再按下開始。';
  if(selected&&session.type==='vehicle') detail=`已選擇：**${selected.name}**\n稀有度：**${selected.asset.rarity||'普通'}**｜資產增益強度：**${assetBuffPower(selected.id).toFixed(2)}x**`;
  if(selected&&session.type==='pet') detail=`已選擇：**${selected.name}**\n目前幸福度：**${selected.pet.happiness}/100**｜幸福度會影響臨場表現`;
  return new EmbedBuilder().setColor(session.type==='vehicle'?0xE74C3C:0xF39CBB).setTitle(session.type==='vehicle'?'🏁 地下街頭競速':'🐾 寵物障礙競賽').setDescription(`${detail}\n\n下注：**${fmt(session.bet)}**\n獎勵：冠軍 ${session.type==='vehicle'?'2.5':'3'} 倍、亞軍 ${session.type==='vehicle'?'1.2':'1.25'} 倍\n體力消耗：**${session.type==='vehicle'?10:8}**`);
}
function raceRows(token,session,disabled=false) {
  const choices=raceChoices(session.guildId,session.userId,session.type).slice(0,25);
  const menu=new StringSelectMenuBuilder().setCustomId(`race_select:${token}`).setPlaceholder(session.type==='vehicle'?'選擇你的汽車或機車':'選擇你的寵物').setDisabled(disabled).addOptions(choices.map(choice=>({label:choice.name.slice(0,100),description:session.type==='vehicle'?`持有 ${choice.quantity} 輛`:`幸福度 ${choice.happiness}/100`,value:choice.id,default:choice.id===session.selectedId})));
  return [new ActionRowBuilder().addComponents(menu),new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`race_start:${token}`).setLabel('開始競賽').setEmoji(session.type==='vehicle'?'🏁':'🐾').setStyle(ButtonStyle.Success).setDisabled(disabled||!session.selectedId))];
}
function raceSelectionPayload(token,session) {
  const embed=raceSelectionEmbed(session),payload={embeds:[embed],components:raceRows(token,session),attachments:[],files:[]};
  if(session.type!=='vehicle'||!session.selectedId) return payload;
  const selected=raceChoiceInfo(session.guildId,session.userId,session.type,session.selectedId);
  if(!selected?.asset?.image) return payload;
  const extension=extname(selected.asset.image)||'.jpg',fileName=`selected_race_vehicle${extension}`;
  embed.setImage(`attachment://${fileName}`);
  payload.files=[new AttachmentBuilder(assetPath(selected.asset.image),{name:fileName})];
  return payload;
}
function vehicleRacePower(g,u,assetId) {
  const asset=assetCatalog[assetId]||{},priceBonus=Math.max(0,Math.min(2.2,Math.log10(Math.max(1000,asset.price||1000))-3));
  return 1.5+(raceRarityBonus[asset.rarity]||0)+priceBonus+Math.min(2.2,Math.max(0,assetBuffPower(assetId)-1)*1.4)+vehicleModPerformance(g,u,assetId).race;
}
const WEB_VEHICLE_PVP_WAIT_MS=10*60*1000;
const WEB_VEHICLE_PVP_START_DELAY_MS=1400;
const WEB_VEHICLE_PVP_STAGE_MS=950;
const WEB_VEHICLE_PVP_STAGES=6;
const WEB_VEHICLE_PVP_RESULT_MS=20*60*1000;
const WEB_VEHICLE_PVP_CODE_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function webVehiclePvpRoomCode() {
  for(let attempt=0;attempt<20;attempt++) {
    let code='';
    for(let index=0;index<6;index++) code+=WEB_VEHICLE_PVP_CODE_ALPHABET[Math.floor(Math.random()*WEB_VEHICLE_PVP_CODE_ALPHABET.length)];
    if(!db.prepare('SELECT 1 FROM web_vehicle_pvp_races WHERE room_code=?').get(code)) return code;
  }
  throw new Error('暫時無法建立房間碼，請稍後再試');
}
function webVehiclePvpAsset(g,u,assetId) {
  const info=raceChoiceInfo(g,u,'vehicle',assetId);
  if(!info) return null;
  const image=info.asset.image||info.asset.images?.[0]||null;
  return {
    id:assetId,name:info.name,category:info.asset.category,rarity:info.asset.rarity||'普通',
    image:image?`/assets/${image.split('/').map(encodeURIComponent).join('/')}`:null,
    power:Number(vehicleRacePower(g,u,assetId).toFixed(2))
  };
}
function webVehiclePvpChoices(g,u) {
  return raceChoices(g,u,'vehicle').map(choice=>({...webVehiclePvpAsset(g,u,choice.id),quantity:Number(choice.quantity)||0})).filter(choice=>choice.id);
}
function webVehiclePvpActiveForUser(g,u,excludedRaceId=null) {
  const now=Date.now();
  return Boolean(db.prepare(`SELECT 1 FROM web_vehicle_pvp_races
    WHERE guild_id=? AND race_id<>COALESCE(?, '') AND status IN ('waiting','running') AND expires_at>?
      AND (challenger_id=? OR opponent_id=?) LIMIT 1`).get(g,excludedRaceId,now,u,u));
}
function webVehiclePvpGenerate(g,players) {
  const scene=raceScenes[Math.floor(Math.random()*raceScenes.length)];
  const entrants=players.map(player=>({...player,power:vehicleRacePower(g,player.id,player.assetId),distance:0}));
  const events=[];
  for(let stage=1;stage<=WEB_VEHICLE_PVP_STAGES;stage++) {
    const framePlayers=entrants.map(entry=>{
      const burst=Math.random()<(scene.id==='street'?0.17:scene.id==='drift'?0.14:0.1)?(scene.id==='drift'?9:7):0;
      const mistake=scene.id==='mountain'&&Math.random()<0.08?-5:0;
      const delta=Math.max(4,10+Math.random()*8+entry.power+burst+mistake);
      entry.distance+=delta;
      const event=mistake<0?'彎道失誤':burst>0?'氮氣爆發':stage===WEB_VEHICLE_PVP_STAGES?'全速衝線':'穩定推進';
      return {id:entry.id,distance:Number(entry.distance.toFixed(2)),delta:Number(delta.toFixed(2)),event};
    });
    events.push({stage,title:stage===1?'起跑！':stage===WEB_VEHICLE_PVP_STAGES?'最後衝線':`第 ${stage} 賽段`,players:framePlayers});
  }
  const ranking=[...entrants].sort((a,b)=>b.distance-a.distance),isDraw=Math.abs(ranking[0].distance-ranking[1].distance)<1;
  return {scene,events,isDraw,winnerId:isDraw?null:ranking[0].id,finishDistance:Math.max(...ranking.map(entry=>entry.distance)),ranking:ranking.map(entry=>entry.id)};
}
function webVehiclePvpExpireWaiting() {
  const now=Date.now();
  db.prepare(`UPDATE web_vehicle_pvp_races SET status='cancelled',updated_at=? WHERE status='waiting' AND expires_at<=?`).run(now,now);
}
function settleWebVehiclePvpRace(raceId,now=Date.now()) {
  const due=db.prepare("SELECT * FROM web_vehicle_pvp_races WHERE race_id=? AND status='running' AND settled_at IS NULL AND finishes_at<=?").get(raceId,now);
  if(!due) return null;
  db.exec('BEGIN IMMEDIATE');
  try {
    const race=db.prepare("SELECT * FROM web_vehicle_pvp_races WHERE race_id=? AND status='running' AND settled_at IS NULL AND finishes_at<=?").get(raceId,now);
    if(!race){db.exec('COMMIT');return null;}
    const ids=[race.challenger_id,race.opponent_id];
    let settlement;
    if(race.is_draw) {
      for(const id of ids) changeBalanceUnlocked(race.guild_id,id,race.bet,'web_pvp_refund',ids.find(other=>other!==id),'網站載具 PVP 平手退款');
      settlement={draw:true,credited:race.bet,rake:0,rakeRate:0};
    } else {
      const loserId=ids.find(id=>id!==race.winner_id);
      settlement={draw:false,...creditPvpPrize(race.guild_id,race.winner_id,race.bet,race.bet*2,'web_pvp_wager',loserId,'網站載具 PVP 勝者獎池',{unlocked:true})};
    }
    settlement.balances=Object.fromEntries(ids.map(id=>[id,balance(race.guild_id,id)]));
    db.prepare("UPDATE web_vehicle_pvp_races SET status='finished',result_json=?,settled_at=?,updated_at=? WHERE race_id=? AND settled_at IS NULL")
      .run(JSON.stringify(settlement),now,now,race.race_id);
    db.exec('COMMIT');
    return settlement;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function settleDueWebVehiclePvpRaces() {
  webVehiclePvpExpireWaiting();
  for(const row of db.prepare("SELECT race_id FROM web_vehicle_pvp_races WHERE status='running' AND settled_at IS NULL AND finishes_at<=?").all(Date.now())) {
    try { settleWebVehiclePvpRace(row.race_id); } catch(error) { console.error('Website vehicle PVP settlement failed:',row.race_id,error); }
  }
}
function webVehiclePvpLatestRoom(g,u) {
  settleDueWebVehiclePvpRaces();
  return db.prepare(`SELECT * FROM web_vehicle_pvp_races WHERE guild_id=? AND status IN ('waiting','running') AND expires_at>?
      AND (challenger_id=? OR opponent_id=?) ORDER BY created_at DESC LIMIT 1`).get(g,Date.now(),u,u)
    ||db.prepare(`SELECT * FROM web_vehicle_pvp_races WHERE guild_id=? AND status='finished' AND settled_at>?
      AND (challenger_id=? OR opponent_id=?) ORDER BY settled_at DESC LIMIT 1`).get(g,Date.now()-WEB_VEHICLE_PVP_RESULT_MS,u,u);
}
function webVehiclePvpPublicRoom(race,selfId) {
  if(!race) return null;
  const generated=race.events_json?JSON.parse(race.events_json):null;
  const scene=raceScenes.find(item=>item.id===race.scene_id)||null;
  const now=Date.now(),stage=race.status==='finished'?WEB_VEHICLE_PVP_STAGES:race.status==='running'?Math.max(0,Math.min(WEB_VEHICLE_PVP_STAGES,Math.floor((now-race.started_at)/WEB_VEHICLE_PVP_STAGE_MS)+1)):0;
  const frame=stage&&generated?.events?.[stage-1]||null;
  const playerRows=[
    {id:race.challenger_id,name:race.challenger_name,assetId:race.challenger_asset_id},
    race.opponent_id?{id:race.opponent_id,name:race.opponent_name,assetId:race.opponent_asset_id}:null
  ].filter(Boolean);
  const players=playerRows.map(player=>{
    const vehicle=webVehiclePvpAsset(race.guild_id,player.id,player.assetId)||{id:player.assetId,name:'資產已失效',image:null,rarity:'—',power:0};
    const progressRow=frame?.players?.find(item=>item.id===player.id),distance=progressRow?.distance||0;
    return {...player,isSelf:player.id===selfId,vehicle,distance,event:progressRow?.event||'',progress:generated?.finishDistance?Math.min(100,Number((distance/generated.finishDistance*100).toFixed(1))):0};
  });
  const result=race.result_json?JSON.parse(race.result_json):null;
  return {
    id:race.race_id,code:race.room_code,status:race.status,bet:race.bet,stage,totalStages:WEB_VEHICLE_PVP_STAGES,
    startsAt:race.started_at,finishesAt:race.finishes_at,expiresAt:race.expires_at,
    scene:scene?{id:scene.id,name:scene.name,emoji:scene.emoji,description:scene.description,image:`/assets/${scene.image}`} : null,
    title:frame?.title||(race.status==='waiting'?'等待對手加入':'準備起跑'),players,
    winnerId:race.status==='finished'?race.winner_id:null,draw:race.status==='finished'?Boolean(race.is_draw):false,result,
    canCancel:race.status==='waiting'&&race.challenger_id===selfId
  };
}
async function webVehiclePvpPayload(session) {
  const room=webVehiclePvpLatestRoom(session.guildId,session.userId);
  return {choices:webVehiclePvpChoices(session.guildId,session.userId),room:webVehiclePvpPublicRoom(room,session.userId)};
}
async function webVehiclePvpCreate(session,body) {
  const assetId=String(body.assetId||''),bet=Number(body.bet);
  if(!Number.isSafeInteger(bet)||bet<MIN_BET) throw new Error(`下注至少需要 ${MIN_BET.toLocaleString()} 金幣，且必須是安全整數`);
  if(!webVehiclePvpAsset(session.guildId,session.userId,assetId)) throw new Error('請從自己的車庫選擇汽車或機車');
  if(activeRaceForUser(session.guildId,session.userId)) throw new Error('你目前已有進行中的競速或等待房間');
  validBet(session.guildId,session.userId,bet);
  if(stamina(session.guildId,session.userId)<staminaCost(session.guildId,session.userId,10)) throw new Error('你的體力不足，載具 PVP 需要 10 點體力');
  const user=await client.users.fetch(session.userId),now=Date.now();
  db.prepare(`INSERT INTO web_vehicle_pvp_races(race_id,room_code,guild_id,challenger_id,challenger_name,challenger_asset_id,bet,status,expires_at,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,'waiting',?,?,?)`).run(randomUUID(),webVehiclePvpRoomCode(),session.guildId,session.userId,user.globalName||user.username,assetId,bet,now+WEB_VEHICLE_PVP_WAIT_MS,now,now);
  return webVehiclePvpPayload(session);
}
async function webVehiclePvpJoin(session,body) {
  const code=String(body.code||'').trim().toUpperCase(),assetId=String(body.assetId||'');
  const race=db.prepare("SELECT * FROM web_vehicle_pvp_races WHERE room_code=? AND status='waiting'").get(code);
  if(!race||race.expires_at<=Date.now()) throw new Error('找不到可加入的房間，房碼可能已過期');
  if(race.guild_id!==session.guildId) throw new Error('只能加入同一個 Discord 伺服器的房間');
  if(race.challenger_id===session.userId) throw new Error('不能加入自己建立的房間');
  if(otherActiveRaceForUser(session.guildId,session.userId,race.race_id)) throw new Error('你目前已有其他進行中的競速');
  if(otherActiveRaceForUser(session.guildId,race.challenger_id,race.race_id)) throw new Error('房主目前正在進行其他競速');
  const challengerVehicle=webVehiclePvpAsset(race.guild_id,race.challenger_id,race.challenger_asset_id),opponentVehicle=webVehiclePvpAsset(race.guild_id,session.userId,assetId);
  if(!challengerVehicle) throw new Error('房主的參賽車輛已不存在');
  if(!opponentVehicle) throw new Error('請從自己的車庫選擇汽車或機車');
  for(const id of [race.challenger_id,session.userId]) {
    validBet(race.guild_id,id,race.bet);
    if(stamina(race.guild_id,id)<staminaCost(race.guild_id,id,10)) throw new Error(`${id===session.userId?'你的':'房主的'}體力不足，載具 PVP 需要 10 點體力`);
  }
  const opponent=await client.users.fetch(session.userId),generated=webVehiclePvpGenerate(race.guild_id,[
    {id:race.challenger_id,name:race.challenger_name,assetId:race.challenger_asset_id},
    {id:session.userId,name:opponent.globalName||opponent.username,assetId}
  ]),now=Date.now(),startedAt=now+WEB_VEHICLE_PVP_START_DELAY_MS,finishesAt=startedAt+WEB_VEHICLE_PVP_STAGES*WEB_VEHICLE_PVP_STAGE_MS;
  db.exec('BEGIN IMMEDIATE');
  try {
    const locked=db.prepare("SELECT status FROM web_vehicle_pvp_races WHERE race_id=?").get(race.race_id);
    if(locked?.status!=='waiting') throw new Error('其他玩家已先加入這個房間');
    for(const id of [race.challenger_id,session.userId]) {
      const cost=staminaCost(race.guild_id,id,10);
      const consumed=db.prepare('UPDATE player_stats SET stamina=stamina-? WHERE guild_id=? AND user_id=? AND stamina>=?').run(cost,race.guild_id,id,cost);
      if(Number(consumed.changes)!==1) throw new Error('其中一位玩家的體力已不足');
      changeBalanceUnlocked(race.guild_id,id,-race.bet,'web_pvp_wager',[race.challenger_id,session.userId].find(other=>other!==id),'網站載具 PVP 下注');
    }
    db.prepare(`UPDATE web_vehicle_pvp_races SET opponent_id=?,opponent_name=?,opponent_asset_id=?,scene_id=?,status='running',events_json=?,winner_id=?,is_draw=?,started_at=?,finishes_at=?,expires_at=?,updated_at=? WHERE race_id=? AND status='waiting'`)
      .run(session.userId,opponent.globalName||opponent.username,assetId,generated.scene.id,JSON.stringify(generated),generated.winnerId,generated.isDraw?1:0,startedAt,finishesAt,finishesAt+WEB_VEHICLE_PVP_RESULT_MS,now,race.race_id);
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return webVehiclePvpPayload(session);
}
async function webVehiclePvpCancel(session,body) {
  const code=String(body.code||'').trim().toUpperCase(),now=Date.now();
  const result=db.prepare("UPDATE web_vehicle_pvp_races SET status='cancelled',updated_at=? WHERE room_code=? AND guild_id=? AND challenger_id=? AND status='waiting'")
    .run(now,code,session.guildId,session.userId);
  if(Number(result.changes)!==1) throw new Error('這個房間無法取消，可能已開始或已過期');
  return {choices:webVehiclePvpChoices(session.guildId,session.userId),room:null};
}
const webVehiclePvpSettlementTimer=setInterval(settleDueWebVehiclePvpRaces,1000);
webVehiclePvpSettlementTimer.unref();
function petRacePower(pet) {
  const product=petCatalog[pet.petId]||{};
  return 1.5+(pet.happiness??100)/28+Math.min(1.8,(product.price||1000)/9000);
}
function raceTrackText(entrants) {
  const ordered=[...entrants].sort((a,b)=>b.distance-a.distance),width=16;
  return ordered.map((entry,index)=>{const filled=Math.max(1,Math.min(width,Math.round(entry.distance/105*width)));return `**${index+1}.** ${entry.icon} ${entry.name}\n${'▰'.repeat(filled)}${'▱'.repeat(width-filled)} ${Math.round(entry.distance)}m`;}).join('\n');
}
function competitionResultMessage(type,place) {
  const winMessages=type==='vehicle'?
    [
      '引擎聲逐漸安靜，全場只剩下你的名字。你不是越過終點線，而是把終點線變成了自己的簽名。',
      '後照鏡裡已經看不見對手——今晚這條賽道，只記得你的尾燈。',
      '速度會被刷新，但這場勝利不會。你用最漂亮的方式證明，冠軍早有歸屬。'
    ]:
    [
      '牠帶著你的信任衝過終點。這面冠軍不是運氣，而是你們之間最漂亮的默契。',
      '小小的腳步跑出了全場最大的歡呼——今天的冠軍，值得最多的摸摸與零食。',
      '牠回頭確認你還在，接著把所有對手留在身後。這場勝利屬於你們兩個。'
    ];
  const secondMessages=type==='vehicle'?
    ['只差半個車身！亞軍不是終點，而是下一場冠軍的起跑線。','輪胎還熱、戰意未熄。你已經讓冠軍開始擔心下一次碰面。']:
    ['差一點就摸到冠軍，但牠已經跑得非常漂亮——記得回家多給一份零食。','亞軍也值得掌聲；牠跑回你身邊的那一刻，名次已經不是最重要的事。'];
  const loseMessages=type==='vehicle'?
    ['你的油門踩得很有感情，可惜速度完全沒有。','別人是在競速，你比較像開著方向燈找停車位。','終點線等你等到都快下班了。','車沒有問題，問題可能坐在方向盤後面。']:
    ['牠跑得很努力，至於你……零食是不是買錯牌子了？','其他寵物在比賽，你家的比較像來交朋友。','名次很誠實：光靠可愛真的不一定能奪冠。','牠已經盡力了，回去先檢討一下飼主吧。'];
  const pool=place===1?winMessages:place===2?secondMessages:loseMessages;
  return pool[Math.floor(Math.random()*pool.length)];
}
function activeRaceForUser(g,u) {
  if([...raceSessions.values()].some(s=>s.guildId===g&&s.userId===u&&s.expiresAt>Date.now())) return true;
  if([...pvpRaceSessions.values()].some(s=>s.guildId===g&&[s.challengerId,s.opponentId].includes(u)&&s.status!=='done'&&s.expiresAt>Date.now())) return true;
  return webVehiclePvpActiveForUser(g,u);
}
function otherActiveRaceForUser(g,u,excludedToken) {
  if([...raceSessions.values()].some(s=>s.guildId===g&&s.userId===u&&s.expiresAt>Date.now())) return true;
  if([...pvpRaceSessions.entries()].some(([token,s])=>token!==excludedToken&&s.guildId===g&&[s.challengerId,s.opponentId].includes(u)&&s.status!=='done'&&s.expiresAt>Date.now())) return true;
  return webVehiclePvpActiveForUser(g,u,excludedToken);
}
function pvpRaceChallengeRow(token,disabled=false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`pvp_race_accept:${token}`).setLabel('接受挑戰').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`pvp_race_reject:${token}`).setLabel('拒絕挑戰').setEmoji('✖️').setStyle(ButtonStyle.Danger).setDisabled(disabled)
  );
}
function pvpRaceEmbed(session) {
  const getName=id=>session.names[id]||'玩家';
  const choiceName=id=>session.selections[id]?(raceChoiceInfo(session.guildId,id,session.type,session.selections[id])?.name||'已失效'):'尚未選擇';
  return new EmbedBuilder().setColor(session.type==='vehicle'?0xE74C3C:0xF39CBB)
    .setTitle(session.type==='vehicle'?'🏁 競速 PVP 挑戰':'🐾 寵物競速 PVP 挑戰')
    .setDescription(`**${getName(session.challengerId)}** vs **${getName(session.opponentId)}**\n\n${getName(session.challengerId)}：**${choiceName(session.challengerId)}**\n${getName(session.opponentId)}：**${choiceName(session.opponentId)}**\n\n每人下注：**${fmt(session.bet)}**\n冠軍取得獎池：**${fmt(session.bet*2)}**\n每人消耗：**${session.type==='vehicle'?10:8} 體力**`)
    .setFooter({text:'雙方各自選擇參賽者；挑戰者在兩人完成後開始比賽'});
}
function pvpRaceRows(token,session,disabled=false) {
  const rows=[];
  for(const userId of [session.challengerId,session.opponentId]) {
    const choices=raceChoices(session.guildId,userId,session.type).slice(0,25);
    const menu=new StringSelectMenuBuilder().setCustomId(`pvp_race_select:${token}:${userId}`).setPlaceholder(`${session.names[userId]}：選擇${session.type==='vehicle'?'車輛':'寵物'}`).setDisabled(disabled);
    menu.addOptions(choices.map(c=>({label:c.name.slice(0,100),description:session.type==='vehicle'?`持有 ${c.quantity} 輛`:`幸福度 ${c.happiness}/100`,value:c.id,default:c.id===session.selections[userId]})));
    rows.push(new ActionRowBuilder().addComponents(menu));
  }
  rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`pvp_race_start:${token}`).setLabel('開始 PVP').setEmoji('🏁').setStyle(ButtonStyle.Success).setDisabled(disabled||!session.selections[session.challengerId]||!session.selections[session.opponentId])));
  return rows;
}
function pvpRacePayload(token,session,focusUserId=null) {
  const embed=pvpRaceEmbed(session),payload={embeds:[embed],components:pvpRaceRows(token,session),attachments:[],files:[]};
  const userId=focusUserId||session.opponentId||session.challengerId,id=session.selections[userId];
  if(!id) return payload;
  const info=raceChoiceInfo(session.guildId,userId,session.type,id),image=info?(session.type==='vehicle'?info.asset?.image:petCatalog[id]?.image):null;
  if(!image) return payload;
  const fileName=`pvp_selected${extname(image)||'.jpg'}`;
  embed.setImage(`attachment://${fileName}`);
  payload.files=[new AttachmentBuilder(assetPath(image),{name:fileName})];
  return payload;
}
async function runPvpCompetition(i,token,session) {
  const ids=[session.challengerId,session.opponentId],cost=session.type==='vehicle'?10:8;
  const infos=ids.map(id=>raceChoiceInfo(session.guildId,id,session.type,session.selections[id]));
  if(infos.some(x=>!x)) throw new Error('其中一位玩家的參賽資產已不存在。');
  for(const id of ids){validBet(session.guildId,id,session.bet);if(stamina(session.guildId,id)<staminaCost(session.guildId,id,cost)) throw new Error(`${session.names[id]} 的體力不足。`);}
  for(const id of ids){consumeStamina(session.guildId,id,cost);changeBalance(session.guildId,id,-session.bet,'pvp_wager',ids.find(x=>x!==id),session.type==='vehicle'?'競速 PVP':'寵物競速 PVP');}
  session.charged=true;
  if(session.type==='pet') for(const id of ids) db.prepare('UPDATE player_pets SET happiness=MAX(0,happiness-8) WHERE guild_id=? AND user_id=? AND pet_id=?').run(session.guildId,id,session.selections[id]);
  const scene=session.type==='vehicle'?raceScenes[Math.floor(Math.random()*raceScenes.length)]:null;
  if(scene){await i.editReply({embeds:[new EmbedBuilder().setColor(scene.color).setTitle(`${scene.emoji} PVP 賽事：${scene.name}`).setDescription(`${scene.description}\n\n雙方已就位，賽事即將開始……`).setImage(`attachment://${scene.fileName}`)],components:[],attachments:[],files:[new AttachmentBuilder(assetPath(scene.image),{name:scene.fileName})]});await sleep(1800);}
  const entrants=ids.map((id,index)=>({id,name:`${session.names[id]}｜${infos[index].name}`,icon:session.type==='vehicle'?'🏎️':'🐾',power:session.type==='vehicle'?vehicleRacePower(session.guildId,id,session.selections[id]):petRacePower(infos[index].pet),distance:0}));
  for(let frame=1;frame<=6;frame++){
    entrants.forEach(entry=>{const burst=Math.random()<(scene?.id==='street'?0.17:scene?.id==='drift'?0.14:0.1)?(scene?.id==='drift'?9:7):0;const mistake=scene?.id==='mountain'&&Math.random()<0.08?-5:0;entry.distance+=Math.max(4,10+Math.random()*8+entry.power+burst+mistake);});
    await i.editReply({embeds:[new EmbedBuilder().setColor(scene?.color||0xF39CBB).setTitle(`${scene?`${scene.emoji} ${scene.name}｜`:''}${frame===6?'衝線！':frame===1?'起跑！':`第 ${frame} 賽段`}`).setDescription(raceTrackText(entrants))],components:[],attachments:[],files:[]});
    await sleep(650);
  }
  const ranking=[...entrants].sort((a,b)=>b.distance-a.distance),draw=Math.abs(ranking[0].distance-ranking[1].distance)<1;
  let result;
  if(draw){for(const id of ids) changeBalance(session.guildId,id,session.bet,'pvp_wager',id,'PVP 平手退款');result='雙方幾乎同時衝線，下注已全數退回。';}
  else {
    const settlement=creditPvpPrize(session.guildId,ranking[0].id,session.bet,session.bet*2,'pvp_wager',ranking[1].id,'PVP 勝者獎池');
    const rakeText=settlement.rake?`（高額賭局抽成 ${Math.round(settlement.rakeRate*100)}%：${fmt(settlement.rake)}）`:'';
    result=`🏆 **${session.names[ranking[0].id]}** 奪得勝利並入帳 **${fmt(settlement.credited)}**！${rakeText}`;
  }
  session.settled=true;session.status='done';pvpRaceSessions.delete(token);
  return i.editReply({embeds:[new EmbedBuilder().setColor(draw?0xC0C0C0:0xFFD700).setTitle(session.type==='vehicle'?'🏁 競速 PVP 完成':'🐾 寵物競速 PVP 完成').setDescription(`${ranking.map((e,n)=>`${n+1}. ${e.icon} **${e.name}**`).join('\n')}\n\n${result}\n\n${ids.map(id=>`${session.names[id]}：**${fmt(balance(session.guildId,id))}**`).join('\n')}`)],components:[],attachments:[],files:[]});
}
const liarDiceFaces=['⚀','⚁','⚂','⚃','⚄','⚅'];
const liarDicePlayerIds=session=>[session.challengerId,session.opponentId];
const liarDiceOtherPlayer=(session,userId)=>liarDicePlayerIds(session).find(id=>id!==userId);
const liarDiceRoll=()=>Array.from({length:5},()=>1+Math.floor(Math.random()*6));
const liarDiceActiveForUser=(guildId,userId,excludedToken=null)=>[...liarDiceSessions.entries()].some(([token,session])=>token!==excludedToken&&session.guildId===guildId&&session.status!=='done'&&liarDicePlayerIds(session).includes(userId)&&session.expiresAt>Date.now());
function liarDiceChallengeRow(token,disabled=false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`liar_dice_accept:${token}`).setLabel('接受挑戰').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`liar_dice_reject:${token}`).setLabel('拒絕挑戰').setEmoji('✖️').setStyle(ButtonStyle.Danger).setDisabled(disabled)
  );
}
function liarDiceActionRow(token,disabled=false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`liar_dice_view:${token}`).setLabel('查看我的骰子').setEmoji('👁️').setStyle(ButtonStyle.Secondary).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`liar_dice_bid:${token}`).setLabel('喊骰').setEmoji('📣').setStyle(ButtonStyle.Primary).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`liar_dice_call:${token}`).setLabel('抓吹牛').setEmoji('🫵').setStyle(ButtonStyle.Danger).setDisabled(disabled)
  );
}
function liarDiceChallengeEmbed(session) {
  return new EmbedBuilder().setColor(0x8E44AD).setTitle('🎲 骰盅吹牛｜雙人 PVP 挑戰')
    .setDescription(`**${session.names[session.challengerId]}** 挑戰 **${session.names[session.opponentId]}**\n\n每人下注：**${fmt(session.bet)}**\n勝者獎池：**${fmt(session.bet*2)}**\n每人消耗：**5 體力**\n\n**核心規則**\n• 每人秘密持有 5 顆骰子\n• 1 點是百搭，可計入任何 2～6 點\n• 喊骰必須提高數量，或在同數量提高點數\n• 認為上一家喊太大時，可直接「抓吹牛」並開盅\n\n挑戰將在 **60 秒**後失效。`);
}
function liarDiceGameEmbed(session,resultText=null) {
  const currentBid=session.bid?`**${session.bid.quantity} 顆 ${session.bid.face} 點**（${session.names[session.bid.bidderId]} 喊）`:'尚未喊骰';
  const turnName=session.names[session.currentId]||'玩家';
  const recent=session.lastAction?`\n上一動作：${session.lastAction}`:'';
  return new EmbedBuilder().setColor(resultText?0xF5B942:0x6C3483).setTitle(resultText?'🎲 骰盅吹牛｜開盅結果':'🎲 骰盅吹牛｜對局中')
    .setDescription(resultText||`**${session.names[session.challengerId]}** vs **${session.names[session.opponentId]}**\n每人 5 顆骰子｜1 點為百搭\n\n目前喊注：${currentBid}${recent}\n\n輪到：<@${session.currentId}> **${turnName}**\n請選擇繼續「喊骰」，或對上一個喊注「抓吹牛」。`)
    .setFooter({text:resultText?'本局已完成':'每次行動限時 2 分鐘；逾時會退款，但不退體力'});
}
function liarDicePrivateText(session,userId) {
  const dice=session.dice[userId]||[];
  return `你的骰子：\n# ${dice.map(value=>liarDiceFaces[value-1]).join('　')}\n點數：**${dice.join('、')}**\n\n只有你能看到這組骰子；**1 點可當作任何 2～6 點**。`;
}
function lockLiarDiceWagers(session) {
  const ids=liarDicePlayerIds(session);
  db.exec('BEGIN IMMEDIATE');
  try {
    for(const id of ids) {
      const current=ensureWallet(session.guildId,id);
      if(current<session.bet) throw new Error(`${session.names[id]} 的金幣不足。`);
    }
    for(const id of ids) {
      const next=ensureWallet(session.guildId,id)-session.bet;
      db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,session.guildId,id);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
        .run(session.guildId,id,-session.bet,next,'pvp_wager',liarDiceOtherPlayer(session,id),'骰盅吹牛 PVP 下注');
    }
    db.exec('COMMIT');
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function settleLiarDiceWagers(session,winnerId=null) {
  let settlement=null;
  db.exec('BEGIN IMMEDIATE');
  try {
    if(winnerId) {
      settlement=creditPvpPrize(session.guildId,winnerId,session.bet,session.bet*2,'pvp_wager',liarDiceOtherPlayer(session,winnerId),'骰盅吹牛 PVP 勝者獎池',{unlocked:true});
    } else {
      for(const id of liarDicePlayerIds(session)) {
        const next=ensureWallet(session.guildId,id)+session.bet;
        db.prepare('UPDATE wallets SET balance=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(next,session.guildId,id);
        db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
          .run(session.guildId,id,session.bet,next,'wager_return',id,'骰盅吹牛逾時退款');
      }
    }
    db.exec('COMMIT');
    return settlement;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function scheduleLiarDiceExpiry(token) {
  const session=liarDiceSessions.get(token);
  if(!session) return;
  if(session.timer) clearTimeout(session.timer);
  session.timer=setTimeout(async()=>{
    const current=liarDiceSessions.get(token);
    if(!current||current.status==='done'||current.expiresAt>Date.now()) return;
    const wasPlaying=current.status==='playing';
    current.status='done';
    if(wasPlaying&&current.charged&&!current.settled) {
      settleLiarDiceWagers(current);
      current.settled=true;
    }
    liarDiceSessions.delete(token);
    try {
      const channel=await client.channels.fetch(current.channelId);
      const message=await channel?.messages.fetch(current.messageId);
      if(message) await message.edit({embeds:[new EmbedBuilder().setColor(0x607D8B).setTitle('⌛ 骰盅吹牛已逾時').setDescription(wasPlaying?'本局因超過 2 分鐘未操作而結束，雙方下注已退回；已消耗的體力不退還。':'對手沒有在 60 秒內接受挑戰，本次邀請已取消。')],components:[]});
    } catch(error) {
      console.error(`骰盅吹牛逾時訊息更新失敗 token=${token}: ${error.message}`);
    }
  },Math.max(250,session.expiresAt-Date.now()+250));
}
async function runCompetition(i,token,session) {
  const g=session.guildId,u=session.userId,selected=raceChoiceInfo(g,u,session.type,session.selectedId);
  if(!selected) throw new Error('參賽資產已不存在，請重新建立比賽。');
  const happyPetAtStart=session.type==='pet'&&selected.pet.happiness>=80;
  validBet(g,u,session.bet);
  consumeStamina(g,u,session.type==='vehicle'?10:8);
  changeBalance(g,u,-session.bet,'bet',u,session.type==='vehicle'?'競速':'寵物競賽');
  if(session.type==='pet') db.prepare('UPDATE player_pets SET happiness=MAX(0,happiness-8) WHERE guild_id=? AND user_id=? AND pet_id=?').run(g,u,session.selectedId);
  scheduleRandomEvent(i,g,u);
  const scene=session.type==='vehicle'?raceScenes[Math.floor(Math.random()*raceScenes.length)]:null;
  if(scene) {
    const sceneEmbed=new EmbedBuilder().setColor(scene.color).setTitle(`${scene.emoji} 本場賽事：${scene.name}`).setDescription(`參賽車輛：**${selected.name}**\n\n${scene.description}\n\n引擎已就緒，賽事即將開始……`).setImage(`attachment://${scene.fileName}`).setFooter({text:'賽事類型每場隨機抽選'});
    await i.editReply({embeds:[sceneEmbed],components:[],attachments:[],files:[new AttachmentBuilder(assetPath(scene.image),{name:scene.fileName})]});
    await sleep(1800);
  }
  const playerPower=session.type==='vehicle'?vehicleRacePower(g,u,session.selectedId):petRacePower(selected.pet);
  const npcNames=session.type==='vehicle'?['午夜幽靈','灣岸獵手','赤焰車神']:['閃電毛球','暴走肉球','夜行萌獸'];
  const entrants=[{id:'player',name:selected.name,icon:session.type==='vehicle'?'🏎️':'🐾',power:playerPower,distance:0},...npcNames.map((name,index)=>({id:`npc${index}`,name,icon:session.type==='vehicle'?['🚗','🏎️','🚙'][index]:['🐕','🐈','🦜'][index],power:2.5+Math.random()*4,distance:0}))];
  for(let frame=1;frame<=6;frame++) {
    entrants.forEach(entry=>{
      const burstChance=scene?.id==='street'?0.17:scene?.id==='drift'?0.14:0.10;
      const burst=Math.random()<burstChance?(scene?.id==='drift'?9:7):0;
      const mountainMistake=scene?.id==='mountain'&&Math.random()<0.08?-5:0;
      entry.distance+=Math.max(4,10+Math.random()*8+entry.power+burst+mountainMistake);
    });
    const phase=frame===1?'起跑！':frame===6?'衝線！':`第 ${frame} 賽段`;
    await i.editReply({embeds:[new EmbedBuilder().setColor(scene?.color||(session.type==='vehicle'?0xE74C3C:0xF39CBB)).setTitle(`${scene?`${scene.emoji} ${scene.name}｜`:session.type==='vehicle'?'🏁 ':'🐾 '}${phase}`).setDescription(raceTrackText(entrants)).setFooter({text:'稀有度與幸福度提供優勢，但爆發與失誤仍可能逆轉排名'})],components:[],attachments:[],files:[]});
    await sleep(650);
  }
  const ranking=[...entrants].sort((a,b)=>b.distance-a.distance),place=ranking.findIndex(entry=>entry.id==='player')+1;
  const multiplier=place===1?(session.type==='vehicle'?2.5:3):place===2?(session.type==='vehicle'?1.2:1.25):0;
  const payout=Math.floor(session.bet*multiplier),settlement=settleGamePayout(g,u,session.bet,payout,session.type==='vehicle'?'競速':'寵物競賽',{allIn:session.allIn});
  if(session.type==='pet'&&place===1&&happyPetAtStart) incrementAchievementProgress(g,u,'happyPetRaceWins');
  const profit=settlement.credited-session.bet,components=settlement.dog?dogChaseRow(u,settlement.stolen):undefined;
  const resultLines=ranking.map((entry,index)=>`${index+1}. ${entry.icon} **${entry.name}**`).join('\n');
  const resultMessage=competitionResultMessage(session.type,place);
  raceSessions.delete(token);
  return i.editReply({embeds:[new EmbedBuilder().setColor(place===1?0xFFD700:place===2?0xC0C0C0:0x6C757D).setTitle(`${place===1?'🏆':place===2?'🥈':'🏁'} ${scene?scene.name:session.type==='vehicle'?'競速':'寵物競賽'}完成`).setDescription(`${resultLines}\n\n${scene?`賽事類型：**${scene.emoji} ${scene.name}**\n`:''}你的名次：**第 ${place} 名**\n本局結算：**${profit>=0?'+':''}${fmt(profit)}**${titleLuckNotice(settlement)}\n目前金幣：**${fmt(balance(g,u))}**\n\n**${resultMessage}**`)],components:components?[components]:[],attachments:[],files:[]});
}
const POLICE_DOG_TEXT = '🐕‍🦺 乎有龐然大物拔山倒樹而來——警犬「猛博美」從暗處飛撲而出！';
function rollEscapeEvent(context='heist') {
  const roll=Math.random();
  if(roll<0.04) return {id:'police_dog',title:'🐕‍🦺 警犬突襲',text:POLICE_DOG_TEXT,modifier:0,forceFail:true,scene:randomPoliceDogScene()};
  if(roll<0.24) return {id:'roadblock',title:'🚧 臨時封鎖',text:'前方突然架起臨時路障，撤離速度大幅下降。',modifier:-5,forceFail:false};
  if(roll<0.46) return {id:'shortcut',title:'🗺️ 神祕捷徑',text:'你發現一條情報中沒有標示的捷徑，成功拉開追兵距離。',modifier:5,forceFail:false};
  if(roll<0.66) return {id:'decoy',title:'🎭 誘餌奏效',text:context==='jail'?'巡邏人員被遠處的聲響引開，你獲得短暫空檔。':'預先安排的誘餌車成功引開一部分警力。',modifier:4,forceFail:false};
  if(roll<0.78) return {id:'wrong_turn',title:'↩️ 走錯方向',text:'慌亂中轉錯路口，只能繞路尋找出口。',modifier:-4,forceFail:false};
  return {id:'clear',title:'🌙 路線暢通',text:'撤離路線暫時沒有異狀，追兵仍在後方緊追。',modifier:0,forceFail:false};
}
const mahjongTiles=['🀇','🀈','🀉','🀊','🀋','🀌','🀍','🀎','🀏','🀙','🀚','🀛','🀜','🀝','🀞','🀟','🀠','🀡','🀐','🀑','🀒','🀓','🀔','🀕','🀖','🀗','🀘','🀀','🀁','🀂','🀃','🀄','🀅','🀆'];
const mahjongFlowers=['🌸春','🌺夏','🍁秋','❄️冬','🌸梅','🌺蘭','🌼菊','🎋竹'];
const isMahjongBot=id=>id.startsWith('cpu:');
function shuffledMahjongWall() {
  const wall=[...mahjongTiles.flatMap(tile=>[tile,tile,tile,tile]),...mahjongFlowers];
  for(let x=wall.length-1;x>0;x--){const y=Math.floor(Math.random()*(x+1));[wall[x],wall[y]]=[wall[y],wall[x]];}
  return wall;
}
function taiwanMahjongDraw(game,playerId) {
  let tile=game.wall.pop();
  while(tile&&mahjongFlowers.includes(tile)) { game.flowers.get(playerId).push(tile); tile=game.wall.pop(); }
  if(tile) game.hands.get(playerId).push(tile);
  return tile;
}
function taiwanMahjongCanMeld(counts,needed) {
  const index=counts.findIndex(count=>count>0);
  if(index<0) return needed===0;
  if(needed<=0) return false;
  if(counts[index]>=3) { counts[index]-=3; if(taiwanMahjongCanMeld(counts,needed-1)) { counts[index]+=3; return true; } counts[index]+=3; }
  const suitStart=Math.floor(index/9)*9;
  if(index<27&&index<=suitStart+6&&counts[index+1]>0&&counts[index+2]>0) {
    counts[index]--;counts[index+1]--;counts[index+2]--;
    if(taiwanMahjongCanMeld(counts,needed-1)) { counts[index]++;counts[index+1]++;counts[index+2]++; return true; }
    counts[index]++;counts[index+1]++;counts[index+2]++;
  }
  return false;
}
function taiwanMahjongWin(hand,melds=[]) {
  const needed=5-melds.length;
  if(needed<0||hand.length!==needed*3+2) return false;
  const counts=mahjongTiles.map(tile=>hand.filter(value=>value===tile).length);
  for(let index=0;index<counts.length;index++) if(counts[index]>=2) {
    counts[index]-=2;
    if(taiwanMahjongCanMeld(counts,needed)) { counts[index]+=2; return true; }
    counts[index]+=2;
  }
  return false;
}
function mahjongRoomRow(token,disabled=false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`mahjong_join:${token}`).setLabel('加入牌桌').setEmoji('🪑').setStyle(ButtonStyle.Primary).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`mahjong_start:${token}`).setLabel('開始對局').setEmoji('🀄').setStyle(ButtonStyle.Success).setDisabled(disabled)
  );
}
function mahjongPlayerLabel(id) { return isMahjongBot(id)?`🤖 電腦 ${id.split(':')[1]}`:`<@${id}>`; }
function mahjongDiscard(game,playerId,index) {
  const hand=game.hands.get(playerId);
  if(!hand||!Number.isInteger(index)||index<0||index>=hand.length) throw new Error('指定的手牌不存在');
  const [tile]=hand.splice(index,1);
  game.discards.get(playerId).push(tile);
  game.lastDiscard={playerId,tile};
  game.state='claim';
  return tile;
}
function mahjongBotDiscardIndex(hand) {
  const counts=new Map(); hand.forEach(tile=>counts.set(tile,(counts.get(tile)||0)+1));
  const singles=hand.map((tile,index)=>({tile,index})).filter(({tile})=>counts.get(tile)===1);
  return (singles.length?singles:hand.map((tile,index)=>({tile,index})))[Math.floor(Math.random()*(singles.length||hand.length))].index;
}
function mahjongChiTiles(hand,tile) {
  const index=mahjongTiles.indexOf(tile); if(index<0||index>=27) return [];
  const start=Math.floor(index/9)*9,options=[];
  for(const offsets of [[-2,-1],[-1,1],[1,2]]) {
    const indices=offsets.map(offset=>index+offset);
    if(indices.every(value=>value>=start&&value<start+9)) {
      const tiles=indices.map(value=>mahjongTiles[value]),copy=[...hand];
      if(tiles.every(value=>{const at=copy.indexOf(value);if(at<0)return false;copy.splice(at,1);return true;})) options.push(tiles);
    }
  }
  return options;
}
function mahjongClaimActions(game,playerId) {
  const discard=game.lastDiscard,hand=game.hands.get(playerId),melds=game.melds.get(playerId)||[];
  if(!discard||discard.playerId===playerId||!hand) return [];
  const count=hand.filter(tile=>tile===discard.tile).length,actions=[];
  if(taiwanMahjongWin([...hand,discard.tile],melds)) actions.push('hu');
  if(count>=3) actions.push('kong');
  if(count>=2) actions.push('pong');
  const nextId=game.players[(game.players.indexOf(discard.playerId)+1)%4];
  if(playerId===nextId&&mahjongChiTiles(hand,discard.tile).length) actions.push('chi');
  return actions;
}
function createMahjongGame(guildId,ownerId,humanPlayers,bet,mode) {
  const players=[...humanPlayers]; let botNumber=1; while(players.length<4) players.push(`cpu:${botNumber++}`);
  const game={state:'discard',guildId,ownerId,players,humanPlayers,bet,mode,wall:shuffledMahjongWall(),hands:new Map(),discards:new Map(),flowers:new Map(),melds:new Map(),turnIndex:0,lastDiscard:null};
  for(const playerId of players) { game.hands.set(playerId,[]);game.discards.set(playerId,[]);game.flowers.set(playerId,[]);game.melds.set(playerId,[]);for(let count=0;count<16;count++) taiwanMahjongDraw(game,playerId); }
  taiwanMahjongDraw(game,players[0]);
  return game;
}
function mahjongGameEmbed(game,notice='') {
  const currentId=game.players[game.turnIndex],hand=game.hands.get(currentId),discard=game.lastDiscard;
  const summaries=game.players.map(id=>{
    const discarded=game.discards.get(id),recent=discarded.slice(-8).join(' ')||'尚未出牌',flowers=game.flowers.get(id).join(' ')||'無',melds=game.melds.get(id).map(group=>`[${group.join(' ')}]`).join(' ')||'無';
    return `${mahjongPlayerLabel(id)}｜花：${flowers}｜副露：${melds}\n棄牌：${recent}`;
  }).join('\n');
  const action=game.state==='claim'?`可對 ${mahjongPlayerLabel(discard.playerId)} 打出的 **${discard.tile}** 選擇吃、碰、槓、胡，或全員過。`:`輪到 **${mahjongPlayerLabel(currentId)}** 出牌。`;
  return new EmbedBuilder().setColor(0x2E7D32).setTitle(`🀄 台式 16 張麻將｜${game.state==='claim'?'叫牌階段':'出牌階段'}`)
    .setDescription(`${action}\n\n**目前手牌**\n${hand.join(' ')}\n\n${summaries}${notice?`\n\n${notice}`:''}`)
    .setFooter({text:`牌牆剩餘 ${game.wall.length} 張｜莊家 17 張先出，其餘玩家摸 1 打 1；花牌自動補花`});
}
function mahjongGameRows(token,game,disabled=false) {
  const currentId=game.players[game.turnIndex],hand=game.hands.get(currentId)||[];
  if(disabled) return [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`mahjong_closed:${token}`).setLabel('本局已結束').setStyle(ButtonStyle.Secondary).setDisabled(true))];
  if(game.state==='claim') return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`mahjong_claim:${token}:hu`).setLabel('胡').setEmoji('🏆').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`mahjong_claim:${token}:pong`).setLabel('碰').setEmoji('🀄').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`mahjong_claim:${token}:kong`).setLabel('槓').setEmoji('🀫').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`mahjong_claim:${token}:chi`).setLabel('吃').setEmoji('🥢').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`mahjong_claim:${token}:pass`).setLabel('全員過').setStyle(ButtonStyle.Secondary)
  )];
  const menu=new StringSelectMenuBuilder().setCustomId(`mahjong_discard:${token}`).setPlaceholder(`輪到 ${mahjongPlayerLabel(currentId)} 選擇要打出的牌`)
    .addOptions(hand.map((tile,index)=>({label:`打出第 ${index+1} 張 ${tile}`,value:String(index)})));
  const rows=[new ActionRowBuilder().addComponents(menu)];
  if(taiwanMahjongWin(hand,game.melds.get(currentId))) rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`mahjong_self_hu:${token}`).setLabel('自摸胡牌').setEmoji('🏆').setStyle(ButtonStyle.Success)));
  return rows;
}
function settleMahjongGame(game,winnerId=null,method='流局') {
  const reveal=game.players.map(id=>`${mahjongPlayerLabel(id)}\n${game.hands.get(id).join(' ')}`).join('\n\n');
  if(!winnerId) {
    for(const id of game.humanPlayers) changeBalance(game.guildId,id,game.bet,'wager_return',id,'台式麻將流局退還本金');
    return new EmbedBuilder().setColor(0x607D8B).setTitle('🀄 台式麻將｜流局').setDescription(`牌牆已盡，無人胡牌；所有真人玩家已退還本金。\n\n${reveal}`);
  }
  if(game.mode==='solo') {
    const won=winnerId===game.ownerId,payout=won?Math.floor(game.bet*4*weeklyMahjongMultiplier()):0,settlement=settleGamePayout(game.guildId,game.ownerId,game.bet,payout,'麻將');
    return new EmbedBuilder().setColor(won?0x35C46A:0xD94A4A).setTitle('🀄 台式麻將｜胡牌結算').setDescription(`${mahjongPlayerLabel(winnerId)} 以 **${method}** 胡牌！\n\n${reveal}\n\n${won?`🎉 你胡牌，入帳 **${fmt(settlement.credited)}**${taipeiWeekday()===6?'（週六 ×1.5）':''}`:`你本局失敗，損失 ${fmt(game.bet)}。`}${titleLuckNotice(settlement)}\n金庫：${fmt(balance(game.guildId,game.ownerId))}`);
  }
  const pot=Math.floor(game.bet*game.humanPlayers.length*weeklyMahjongMultiplier());
  if(!isMahjongBot(winnerId)) changeBalance(game.guildId,winnerId,pot,'payout',winnerId,'台式麻將胡牌');
  return new EmbedBuilder().setColor(isMahjongBot(winnerId)?0xD94A4A:0x35C46A).setTitle('🀄 台式麻將｜胡牌結算').setDescription(`${mahjongPlayerLabel(winnerId)} 以 **${method}** 胡牌！\n\n${reveal}\n\n${isMahjongBot(winnerId)?'電腦胡牌，本局獎池由莊家收回。':`獎池入帳：**${fmt(pot)}**${taipeiWeekday()===6?'（週六 ×1.5）':''}`}`);
}
function advanceMahjongTurn(game) {
  game.turnIndex=(game.turnIndex+1)%4;
  const playerId=game.players[game.turnIndex];
  if(!taiwanMahjongDraw(game,playerId)) return {finished:true};
  game.state='discard'; game.lastDiscard=null;
  if(!isMahjongBot(playerId)) return {finished:false};
  if(taiwanMahjongWin(game.hands.get(playerId),game.melds.get(playerId))) return {finished:true,winnerId:playerId,method:'自摸'};
  mahjongDiscard(game,playerId,mahjongBotDiscardIndex(game.hands.get(playerId)));
  return {finished:false,botDiscard:true};
}
function removeMahjongTiles(hand,tiles) {
  for(const tile of tiles) { const index=hand.indexOf(tile); if(index<0) throw new Error('手牌已變更，無法叫牌'); hand.splice(index,1); }
}
function applyMahjongClaim(game,playerId,action) {
  const actions=mahjongClaimActions(game,playerId),discard=game.lastDiscard;
  if(!actions.includes(action)) throw new Error('你目前不能使用這個叫牌動作');
  if(action==='hu') return {winnerId:playerId,method:'榮和'};
  const hand=game.hands.get(playerId),melds=game.melds.get(playerId);
  let consumed=[];
  if(action==='pong') consumed=[discard.tile,discard.tile];
  if(action==='kong') consumed=[discard.tile,discard.tile,discard.tile];
  if(action==='chi') consumed=mahjongChiTiles(hand,discard.tile)[0];
  removeMahjongTiles(hand,consumed);
  melds.push([...consumed,discard.tile]);
  game.turnIndex=game.players.indexOf(playerId); game.state='discard'; game.lastDiscard=null;
  if(action==='kong'&&!taiwanMahjongDraw(game,playerId)) return {finished:true};
  return {finished:false};
}
const gameHelpDetails={
  overview:{label:'玩法總覽',emoji:'🎰',hint:'查看所有主要系統',title:'🎰 澳門最大賭場｜玩法總覽',body:`先使用 \`/日常 領取\`、\`/賺錢\` 累積金幣，再用 \`/玩法\` 從下拉式選單選擇喜歡的遊戲下注。\n\n🕹️ 互動機台｜夾娃娃機可操作落爪，夾取車輛、房產、槍枝與彈藥\n🎯 靶場訓練｜打靶前可選擇自己的槍枝，精準槍枝提高命中率\n🧱 風險遊戲｜抽積木、射龍門\n🃏 桌上遊戲｜比大小、大老二、麻將\n🎰 機台遊戲｜角子機、大樂透、賓果、刮刮樂、賽馬\n🎡 免費活動｜幸運輪盤每天免費 5 次，之後每次 100,000，單日最多 25 次\n🚓 團隊玩法｜最多 8 名劫匪對抗 8 名警察\n🏎️ 資產收藏｜房產與載具可提供永久增益\n\n所有 19 款遊戲統一由 \`/玩法\` 進入；夾娃娃機每局 **25,000 金幣／5 體力**。打靶每次消耗 **8 體力**、冷卻 10 分鐘且不消耗彈藥。一般賭場遊戲每局消耗 **10 體力**，最低下注 **${fmt(MIN_BET)}** 且沒有下注上限，也可以輸入「歐印」。`},
  highlow:{label:'比大小',emoji:'🃏',hint:'與莊家各抽一張牌',title:'🃏 比大小',body:'你與莊家各抽一張牌，點數與花色較大者獲勝。勝利獲得下注額 **2 倍**，平手退回下注，落敗則失去下注。'},
  dragon:{label:'射龍門',emoji:'🚪',hint:'判斷第三張牌是否落在門牌中間',title:'🚪 射龍門',body:'先開出兩張門牌，再選擇射牌或不射。第三張牌嚴格落在兩張門牌之間即獲得 **2 倍**；撞柱或射偏會失去下注，不射則退回下注。'},
  horse:{label:'賽馬',emoji:'🏇',hint:'選擇一匹馬觀看即時競賽',title:'🏇 賽馬',body:'從 1～4 號馬選擇一匹下注，畫面會即時更新到衝線。猜中冠軍獲得下注額 **4 倍**。'},
  race:{label:'競速',emoji:'🏁',hint:'駕駛自己的汽車或機車競賽',title:'🏁 地下街頭競速',body:'使用 `/玩法` 選擇「車輛競速」並輸入下注，再從下拉選單挑選自己的載具。冠軍獲得 **2.5 倍**，亞軍獲得 **1.2 倍**派彩，每場消耗 **10 體力**。'},
  petRace:{label:'寵物競賽',emoji:'🐾',hint:'派出自己的寵物參加障礙賽',title:'🐾 寵物障礙競賽',body:'使用 `/玩法` 選擇「寵物競賽」並輸入下注，再派出自己的寵物。冠軍獲得 **3 倍**，亞軍獲得 **1.25 倍**派彩，每場消耗 **8 體力**。'},
  racePvp:{label:'競速 PVP',emoji:'⚔️',hint:'指定玩家進行車輛競速對決',title:'⚔️ 競速 PVP',body:'使用 `/玩法` 選擇「競速 PVP」，輸入對手與下注。雙方各押同額，勝者取得完整獎池；每人消耗 **10 體力**。'},
  petRacePvp:{label:'寵物競速 PVP',emoji:'🐾',hint:'指定玩家進行寵物障礙對決',title:'🐾 寵物競速 PVP',body:'使用 `/玩法` 選擇「寵物競速 PVP」，輸入對手與下注。勝者取得雙方獎池；每人消耗 **8 體力**，參賽寵物幸福度 -8。'},
  liarDice:{label:'骰盅吹牛 PVP',emoji:'🎲',hint:'秘密看骰、輪流喊骰與抓吹牛',title:'🎲 骰盅吹牛｜雙人 PVP',body:'使用 `/玩法` 選擇「骰盅吹牛 PVP」，輸入對手與下注。雙方各擲 **5 顆秘密骰子**，1 點為百搭；雙方各押同額，勝者取得完整獎池。'},
  big2:{label:'大老二',emoji:'🂡',hint:'挑戰五張牌型強度',title:'🂡 大老二挑戰',body:'系統發出 13 張牌並選出最高五張牌型。牌型通過本局強度門檻即可獲得下注額 **2 倍**。'},
  miniGames:{label:'小遊戲大廳',emoji:'🎮',hint:'用單一下拉選單開啟所有遊戲',title:'🎮 小遊戲大廳與圖片版堆積木',body:'使用 `/玩法` 後，可優先直接點選射龍門、賽馬或賓果的快速按鈕，也可以從下拉式選單選擇其他遊戲；需要下注、號碼、馬匹或 PVP 對手時，機器人會自動開啟設定視窗。選單不包含工作與搶劫。「抽積木」完成下注後會提供專屬網站連結，以圖片呈現積木塔的穩定、搖晃與倒塌狀態。玩家從左、中、右三塊積木中選擇一塊抽出，畫面會標示每塊的倒塌率；每次成功後可立即收手領取目前倍率，或繼續挑戰。成功 1～6 次的基礎派彩依序為 **1.1、1.3、1.65、2.2、3、4.4 倍**；普通與緊實積木風險較高，但成功時會額外累加倍率。高塔倒塌會失去本局下注，結果與派彩皆由 Oracle 伺服器保存，重新整理不會重抽。'},
  slots:{label:'角子機',emoji:'🎰',hint:'三軸圖案配對派彩',title:'🎰 角子機',body:'三個 7️⃣ 可獲得 **20 倍**，其他三個相同圖案 **10 倍**，兩個相同圖案 **2 倍**；沒有配對則失去下注。'},
  lottery:{label:'大樂透',emoji:'🎱',hint:'從 1～49 選擇幸運號碼',title:'🎱 大樂透',body:'選擇 1～49 的一個幸運號碼，完全命中系統開出的號碼即可獲得下注額 **40 倍**。'},
  bingo:{label:'賓果',emoji:'🔢',hint:'自選九宮格號碼連線',title:'🔢 賓果',body:'自選 9 個不重複的 1～25 數字組成九宮格。橫、直或斜線完成連線即可獲得下注額 **4 倍**。'},
  scratch:{label:'刮刮樂',emoji:'🪙',hint:'在實體卡面刮開三個圖案',title:'🪙 互動式刮刮樂',body:'購買後按下「開啟實體刮刮卡」，在專屬網頁用手指或滑鼠刮除銀色塗層。刮開達 **45%** 後會自動驗證並派彩。三個相同獲得 **10 倍**，兩個相同獲得 **2 倍**。獎項於下注時由伺服器封存，重新整理不會重抽或重複派彩。'},
  wheel:{label:'幸運輪盤',emoji:'🎡',hint:'每天 5 次免費｜最多 25 次',title:'🎡 幸運輪盤',body:'每天前 **5 次免費**，第 6～25 次每次 **100,000 金幣**，台北時間 00:00 重置。整體中獎率 **75%**、隱藏車大獎率 **8%**；當期大獎每 **3 天**更新一次。'},
  mahjong:{label:'麻將',emoji:'🀄',hint:'台式 16 張｜吃、碰、槓、胡與補花',title:'🀄 台式 16 張麻將',body:'採用四家台式 16 張核心規則：莊家 17 張先出，其他家 16 張摸 1 打 1；花牌會自動補花。輪到自己時從下拉選單選擇出牌；他家打出牌後可依規則選擇吃、碰、槓或胡。單人不足座位由三名電腦補齊，多人桌不足四位也會補電腦。胡牌依 **五組面子加一對將** 判定；流局會退回真人玩家本金。單人胡牌基本派彩 **4 倍**，多人胡牌取得真人玩家獎池；週六獎金 ×1.5。'},
  duel:{label:'PvP 輪盤決鬥',emoji:'⚔️',hint:'指定玩家進行虛構槍械決鬥',title:'⚔️ PvP 輪盤決鬥',body:'指定另一名玩家並下注，選擇左輪或霰彈槍模式。對方接受後輪流行動，勝者取得雙方獎池。'},
  heist:{label:'團隊搶銀行',emoji:'🚓',hint:'8v8 警匪團隊玩法',title:'🚓 8v8 團隊搶銀行',body:`先用 \`/隊伍 建立\` 與 \`/隊伍 邀請\` 組隊，再由隊長使用 \`/團隊搶銀行\`。劫匪與警方各最多 8 人；參戰前必須先從 \`/資產商城\` 的「武器與彈藥」分類購買槍枝及對應彈藥。槍枝永久持有，每次行動消耗一箱彈藥。警員加入並選槍後，必須選擇「正面對抗劫匪」或「呼叫增援」，並在「警方部署」中秘密選擇戰術與追捕載具。可調派標準巡邏車、高速攔截車、特勤裝甲車、警用直升機或警犬運輸車；載具若成功克制劫匪逃跑路線會提高壓制，團隊載具壓制最高 10%。沒有玩家加入警方時仍會出現 NPC 基礎警力。警方勝利每人保底 **${fmt(TEAM_HEIST_POLICE_BASE_REWARD)}**，另平分目標獎池 **${(TEAM_HEIST_POLICE_POOL_RATE*100).toFixed(0)}%**。準備期間隊長可從自己的車庫選擇汽車、機車、飛行器或船隻作為逃跑載具；載具登記的搶劫增益會套用到成功率。建立行動時每名劫匪支付 **${fmt(TEAM_HEIST_PREP_FEE)}** 準備費；地圖、武器、戰術耗材、線人、方案、警方戰術、警方載具與逃跑路線都會影響結果。`},
  money:{label:'賺錢與體力',emoji:'💼',hint:'工作、每日獎勵與體力規則',title:'💼 賺錢與體力',body:`使用 \`/日常 領取\` 取得每日獎勵，或用 \`/賺錢\` 選擇合法工作與冒險行動。可用 \`/日常 體力\` 查看狀態，並從 \`/補給\` 購買及使用恢復用品。`},
  transfers:{label:'玩家轉帳',emoji:'💸',hint:'轉帳、手續費與隨機事件',title:'💸 玩家轉帳',body:'使用 `/轉帳` 指定收款人與金額。轉出玩家需支付原始金額與 **2% 手續費**（小數向上取整，最低 1 金幣），手續費會存入賭場中央寶庫。每筆轉帳有 **5%** 機率遭迷子盜領，可由原轉帳玩家選擇追擊取回本金或放棄；另有 **5%** 機率發生「多按一個 0」，收款人會收到原始金額的 **10 倍**，額外 9 倍由賭場寶庫支付。寶庫不足時不會觸發多按一個 0。'},
  assets:{label:'資產系統',emoji:'🏎️',hint:'獨立商城、房產、載具、交通事業與交易',title:'🏎️ 資產收藏',body:`使用 \`/資產商城\` 查看房產、載具、**21 輛貨運卡車**與 **5 款可直接購買的列車**，購買前可先看圖片。卡車會在物流貨運任務中自動套用持有車輛的最高營收加成，不會重複疊加。資產會附帶永久增益，也能在 \`/車庫\`、\`/停機坪\`、\`/碼頭\` 展示；機場航空、火車、客運、貨運與船運營運統一由 \`/交通事業\` 進入。可在 \`/資產商城\` 購買遊艇碼頭、國際港、深水碼頭與船位擴建；持有任一碼頭即可獨立註冊船運公司，船位決定後續可購入與停泊的船舶數量。交通事業首頁另設列車車庫與每日盲盒，每盒 **50,000**、每日限購 **1 盒**；12 輛盲盒列車最高為傳說，鐵路班次會在配給、盲盒與商城列車之間自動套用最高營收加成。航空公司起始有 **1 個機位**，可購買額外機位，同時派遣多架實際持有的客機執飛。\n\n使用 \`/房地產\` 經營服務式公寓、商辦與飯店：每日首次招商支付維護與保險、每週續期牌照，並可升級至 Lv.10 提高租金；市場事件與建築狀況會影響每期收益。交通公司每天首次營運時會結算維修與保險，每 7 天續期牌照；企業等級、航空機位及鐵路車庫越大，維持成本越高。同一事業每日前 3 趟為完整營收，第 4 趟起每趟降低 5%，最低 50%，台北時間午夜重置。`},
  hideout:{label:'藏身處系統',emoji:'🏚️',hint:'升級據點、展示收藏並抵抗警察攻堅',title:'🏚️ 藏身處建設',body:'使用 `/藏身處`，從自己永久持有的房地產中選擇目前據點。地下金庫提升成功戰利品；武器庫、秘密車庫與保全系統提高團隊搶劫成功率。成功搶劫後的警察攻堅率最高 65%；保全系統每級降低 5%，Lv.5 時為 40%，並會縮短失敗刑期。觸發攻堅後玩家須在 5 分鐘內回到藏身處，選擇持有且有彈藥的武器反擊。藏身處選單也能展示自己的武器、汽機車、飛行器與船隻收藏。'},
  playerHub:{label:'玩家中心',emoji:'👤',hint:'金庫、資料、賭城生涯、成就、造型與稱號',title:'👤 玩家中心',body:'使用 `/玩家 金庫`、`/玩家 資料`、`/玩家 生涯`、`/玩家 成就`、`/玩家 造型` 與 `/玩家 稱號`，集中管理角色資訊、每日與每週城市合約、區域聲望及外觀。'},
  dailyHub:{label:'日常中心',emoji:'📅',hint:'每日獎勵、增益與體力',title:'📅 日常中心',body:'使用 `/日常 領取` 領每日獎勵；`/日常 增益` 查看輪替效果；`/日常 體力` 與 `/日常 回體力` 管理每日體力。'},
  supplyHub:{label:'補給中心',emoji:'🛒',hint:'商城、背包、購買與使用',title:'🛒 補給中心',body:'使用 `/補給 商城` 與 `/補給 背包` 查看物品，再以 `/補給 購買`、`/補給 使用` 完成補給。'},
  pets:{label:'寵物系統',emoji:'🐾',hint:'領養、陪伴、照顧與特殊增益',title:'🐾 寵物陪伴系統',body:'使用 `/寵物 商店` 預覽並領養寵物或購買用品，再用 `/寵物 我的` 設定同行夥伴與使用用品。寵物每天心情 -10，心情低於 20 時特殊功能暫停。'}
};
const commandHelpCategories={
  casino:{label:'🎰 賭場與賺錢',description:'快速面板、工作與搶劫入口',commands:['玩法','賺錢']},
  account:{label:'👤 玩家與經濟',description:'玩家中心、轉帳、銀行與日常',commands:['玩家','轉帳','銀行','日常']},
  shop:{label:'🛒 商城與背包',description:'集中購買、查看及使用補給品',commands:['補給']},
  pets:{label:'🐾 寵物與陪伴',description:'寵物商店及同行夥伴管理',commands:['寵物']},
  assets:{label:'🏎️ 資產與交易',description:'房產、航空與交通事業、載具、改裝、展示、匿名黑市拍賣與賞金追捕',commands:['資產商城','我的資產','藏身處','交通事業','汽車盲盒','汽車盲盒內容','車庫','改裝','停機坪','碼頭','資產交易','批量出售','投資','回收廠','黑市拍賣','賞金獵人']},
  heist:{label:'🚓 團隊與小黑屋',description:'隊伍搶劫、情報、入獄即時選擇與救援',commands:['隊伍','團隊搶銀行','銀行情報','減刑','救援同伴']},
  admin:{label:'🛡️ 管理員與系統',description:'玩法入口及限管理員使用的維護指令',commands:['玩法','造型後台','搶劫公告頻道','單人搶劫機率','稱號設定','資產調整','批量刪除資產','金幣調整','管理員入金','帳務紀錄','經濟監控']}
};
const detailedHelpCommandKeys={玩法:'overview',玩家:'playerHub',日常:'dailyHub',補給:'supplyHub',寵物:'pets',團隊搶銀行:'heist',賺錢:'money',轉帳:'transfers',交通事業:'assets',藏身處:'hideout'};
function commandHelpCategoryRow(selected='casino') {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('game_help_category').setPlaceholder('第一步：選擇指令分類').addOptions(
    Object.entries(commandHelpCategories).map(([value,category])=>({label:category.label,description:category.description,value,default:value===selected}))
  ));
}
function commandHelpCommandRow(categoryKey='casino',selected=null) {
  const category=commandHelpCategories[categoryKey]||commandHelpCategories.casino;
  const options=category.commands.map(name=>{
    const command=commands.find(entry=>entry.name===name);
    return {label:`/${name}`,description:(command?.description||'查看這項指令的使用方法').slice(0,100),value:name,default:name===selected};
  });
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`game_help_command:${categoryKey}`).setPlaceholder('第二步：選擇想了解的指令').addOptions(options));
}
function commandHelpComponents(categoryKey='casino',selected=null) {
  return [commandHelpCategoryRow(categoryKey),commandHelpCommandRow(categoryKey,selected)];
}
function commandOptionUsage(option) {
  const marker=option.required?`<${option.name}>`:`[${option.name}]`;
  return marker;
}
function commandUsages(command) {
  const options=command.options||[],subcommands=options.filter(option=>option.type===1),groups=options.filter(option=>option.type===2);
  const usages=[];
  for(const subcommand of subcommands) usages.push(`/${command.name} ${subcommand.name}${subcommand.options?.length?` ${subcommand.options.map(commandOptionUsage).join(' ')}`:''}`);
  for(const group of groups) for(const subcommand of group.options||[]) usages.push(`/${command.name} ${group.name} ${subcommand.name}${subcommand.options?.length?` ${subcommand.options.map(commandOptionUsage).join(' ')}`:''}`);
  if(!usages.length) usages.push(`/${command.name}${options.length?` ${options.map(commandOptionUsage).join(' ')}`:''}`);
  return usages;
}
function commandHelpOverviewEmbed(categoryKey='casino') {
  const category=commandHelpCategories[categoryKey]||commandHelpCategories.casino;
  const list=category.commands.map(name=>{
    const command=commands.find(entry=>entry.name===name);
    return `**/${name}**｜${command?.description||'查看指令說明'}`;
  }).join('\n');
  return new EmbedBuilder().setColor(0x5865F2).setTitle(`${category.label}｜完整指令導覽`).setDescription(`${category.description}\n\n${list}\n\n先選擇分類，再從第二個下拉選單選擇指令。\n\`<參數>\` 代表必填，\`[參數]\` 代表選填。`);
}
function commandHelpCommandEmbed(commandName) {
  const command=commands.find(entry=>entry.name===commandName);
  if(!command) return commandHelpOverviewEmbed('casino');
  const detailedKey=detailedHelpCommandKeys[commandName],details=detailedKey?gameHelpDetails[detailedKey]:null;
  const usages=commandUsages(command).map(usage=>`\`${usage}\``).join('\n');
  const optionNotes=(command.options||[]).filter(option=>option.type!==1&&option.type!==2).map(option=>`• **${option.name}**｜${option.required?'必填':'選填'}｜${option.description}`).join('\n');
  return new EmbedBuilder().setColor(command.default_member_permissions?0xD94A4A:0x5865F2).setTitle(`📖 /${command.name}`).setDescription(`${command.description}${command.default_member_permissions?'\n\n🛡️ **這是管理員限定指令。**':''}\n\n**使用格式**\n${usages}${optionNotes?`\n\n**參數說明**\n${optionNotes}`:''}${details?`\n\n**詳細玩法**\n${details.body}`:''}\n\n請從下方選單繼續查看其他指令。`);
}
function profileRank(coins) {
  if(coins>=500000) return '👑 賭場傳奇';
  if(coins>=100000) return '💎 金庫大亨';
  if(coins>=50000) return '🏆 豪賭客';
  if(coins>=10000) return '🎲 熟練玩家';
  return '🌱 賭場新秀';
}
const playingCard = c => {
  const rank = rankName[c.rank].padEnd(2, ' '), suit = suitIcon[c.suit];
  return `┌─────────┐\n│ ${rank}      │\n│         │\n│    ${suit}   │\n│         │\n│      ${rank} │\n└─────────┘`;
};
const hiddenCard = () => '┌─────────┐\n│ ░ ░ ░ ░ │\n│ ░ 🂠  ░ │\n│ ░ ░ ░ ░ │\n│ ░  🂠 ░ │\n│ ░ ░ ░ ░ │\n└─────────┘';
function raceTrack(positions, finish = 20) {
  return positions.map((pos, n) => {
    const cells = Array(finish + 1).fill('─');
    cells[Math.min(pos, finish)] = '🐎';
    return `**${n + 1}** ${cells.join('')}🏁`;
  }).join('\n');
}

const integerChoiceOptions=(max,label='數量')=>Array.from({length:max},(_,index)=>({name:`${label} ${index+1}`,value:index+1}));

function petShopSelectRows(userId,selected=null) {
  const options=[
    ...Object.entries(petCatalog).map(([id,pet])=>({label:pet.name,description:`${fmt(pet.price)}｜${pet.bonusText}`,emoji:pet.emoji,value:`pet:${id}`,default:selected===`pet:${id}`})),
    ...Object.entries(petItemCatalog).map(([id,item])=>({label:item.name,description:`${fmt(item.price)}｜${petItemEffectLabel(item)}${petItemTargetLabel(item)?`｜${petItemTargetLabel(item)}`:''}`,emoji:item.emoji,value:`item:${id}`,default:selected===`item:${id}`}))
  ];
  const pages=[];
  for(let index=0;index<options.length;index+=25) pages.push(options.slice(index,index+25));
  return pages.map((page,index)=>new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`pet_shop_select:${userId}:${index}`).setPlaceholder(pages.length===1?'選擇寵物或用品，立即預覽':`選擇寵物或用品（${index+1}/${pages.length}）`).addOptions(page)
  ));
}
function petShopOverviewEmbed() {
  const pets=Object.values(petCatalog).map(p=>`${p.emoji} **${p.name}**${p.rarity?`｜🌟 ${p.rarity}`:''}｜${fmt(p.price)}\n${p.bonusText}${p.hungerMultiplier>1?`｜每日心情消耗 ×${p.hungerMultiplier}`:''}`).join('\n\n');
  const items=Object.values(petItemCatalog).map(item=>`${item.emoji} **${item.name}**｜${fmt(item.price)}｜${petItemEffectLabel(item)}${petItemTargetLabel(item)?`｜${petItemTargetLabel(item)}`:''}`).join('\n');
  return new EmbedBuilder().setColor(0xE8A2C8).setTitle('🐾 迷子寵物店').setDescription(`領養一位陪伴同伴，並在 **/寵物 我的** 設定同行。\n\n${pets}\n\n**寵物用品**\n${items}\n\n寵物每天心情 -10；心情低於 20 時增益暫停。所有消費直接銷毀金幣。`);
}
function petProfileEmbed(g,u) {
  const pets=ownedPets(g,u),active=activePet(g,u);
  if(!pets.length) return new EmbedBuilder().setColor(0x9AA0A6).setTitle('🐾 我的寵物').setDescription('你還沒有寵物。使用 **/寵物 商店** 領養第一位陪伴同伴吧！');
  const inventory=Object.entries(petItemCatalog).map(([id,item])=>{const quantity=db.prepare('SELECT quantity FROM pet_inventory WHERE guild_id=? AND user_id=? AND item_id=?').get(g,u,id)?.quantity||0; return `${item.emoji} ${item.name}${item.permanent?(quantity>0?'｜**已擁有・自動生效**':'｜未擁有'):` × ${quantity}`}`;}).join('\n');
  const lines=pets.map(row=>{const p=petCatalog[row.petId],marker=active?.petId===row.petId?'**同行中**':'收藏'; return `【${marker}】**${petDisplayName(row.petId,row.nickname)}**${p.rarity?`｜🌟 ${p.rarity}`:''}｜心情 ${row.happiness}/100 ${petMoodBar(row.happiness)}\n${p.bonusText}${p.hungerMultiplier>1?`｜食量 ×${p.hungerMultiplier}`:''}${row.happiness<20?'（目前暫停）':''}`;}).join('\n\n');
  return new EmbedBuilder().setColor(0xE8A2C8).setTitle('🐾 我的寵物夥伴').setDescription(`${lines}\n\n**用品背包**\n${inventory}`);
}
function petProfilePayload(g,u) {
  const embed=petProfileEmbed(g,u),active=activePet(g,u);
  if(!active) return {embeds:[embed]};
  if(!active.pet.image) return {embeds:[embed.setFooter({text:`目前同行：${petDisplayName(active.petId,active.nickname)}`})]};
  const path=assetPath(active.pet.image);
  if(!existsSync(path)) return {embeds:[embed.setFooter({text:`目前同行：${petDisplayName(active.petId,active.nickname)}`})]};
  const name=`companion_${active.petId}${extname(path)}`;
  embed.setThumbnail(`attachment://${name}`).setFooter({text:`目前同行：${petDisplayName(active.petId,active.nickname)}`});
  return {embeds:[embed],files:[new AttachmentBuilder(path,{name})]};
}
function petProfileComponents(g,u) {
  const pets=ownedPets(g,u),rows=[];
  if(pets.length) rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`pet_companion:${u}`).setPlaceholder('選擇同行寵物').addOptions(pets.map(row=>({label:petDisplayName(row.petId,row.nickname),value:row.petId})))));
  const active=activePet(g,u);
  const items=Object.entries(petItemCatalog).filter(([id,item])=>!item.permanent&&(db.prepare('SELECT quantity FROM pet_inventory WHERE guild_id=? AND user_id=? AND item_id=?').get(g,u,id)?.quantity||0)>0&&active&&petItemCompatible(item,active.pet));
  if(items.length&&active) rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`pet_care:${u}`).setPlaceholder('使用用品照顧同行寵物').addOptions(items.map(([id,item])=>({label:item.name,description:`心情 +${item.mood}${petItemTargetLabel(item)?`｜${petItemTargetLabel(item)}`:''}`,value:id,emoji:item.emoji})))));
  if(active) rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`pet_rename:${u}`).setLabel('替同行寵物命名').setStyle(ButtonStyle.Primary)));
  return rows;
}
const casinoHubActions=[
  {value:'home',label:'賭場首頁',emoji:'🎰',description:'更新個人快捷面板'},
  {value:'wallet',label:'金庫與信用',emoji:'🏦',description:'查看金幣、負債與可借額度'},
  {value:'profile',label:'玩家資料',emoji:'🪪',description:'查看個人狀態與今日增益'},
  {value:'daily_claim',label:'領取每日獎勵',emoji:'🎁',description:'直接領取今天的免費金幣'},
  {value:'stamina_restore',label:'每日回體力',emoji:'⚡',description:'直接使用今天的免費體力恢復'},
  {value:'supplies',label:'補給總覽',emoji:'🛒',description:'查看體力補給與售價'},
  {value:'inventory',label:'我的背包',emoji:'🎒',description:'查看持有的補給品'},
  {value:'pet_shop',label:'寵物商店',emoji:'🐾',description:'直接挑選寵物或用品'},
  {value:'pets',label:'我的寵物',emoji:'🐶',description:'切換同行夥伴並照顧牠'},
  {value:'asset_shop',label:'資產商城',emoji:'🏛️',description:'直接挑選並購買資產'},
  {value:'assets',label:'我的資產',emoji:'💎',description:'查看收藏與永久增益'},
  {value:'garage',label:'車庫與載具',emoji:'🏎️',description:'查看汽機車、飛行器與船隻'},
  {value:'transport',label:'交通事業',emoji:'🧭',description:'開啟航空、鐵路、客運、貨運與船運'},
  {value:'career',label:'賭城生涯',emoji:'🌆',description:'接取每日與每週城市合約'},
  {value:'games',label:'小遊戲大廳',emoji:'🎮',description:'從選單進入 19 款遊戲'},
  {value:'heist',label:'搶劫日誌',emoji:'🕵️',description:'查看本週搶劫委託與進度'}
];
function casinoHubActionRow(ownerId,selected='home') {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`casino_hub_action:${ownerId}`)
    .setPlaceholder('選擇要直接開啟的功能')
    .addOptions(casinoHubActions.map(action=>({label:action.label,value:action.value,emoji:action.emoji,description:action.description,default:action.value===selected}))));
}
function casinoHubFooterRow(ownerId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`casino_hub_refresh:${ownerId}`).setLabel('返回賭場首頁').setEmoji('🎰').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`casino_hub_help:${ownerId}`).setLabel('完整指令導覽').setEmoji('📖').setStyle(ButtonStyle.Primary)
  );
}
function casinoHubOverviewEmbed(g,u,notice='') {
  const pet=activePet(g,u),status=jailRemaining(g,u)?`🔒 小黑屋 ${jailText(jailRemaining(g,u))}`:hospitalRemaining(g,u)?`🏥 醫院 ${jailText(hospitalRemaining(g,u))}`:'🟢 可自由行動';
  return new EmbedBuilder().setColor(0xD4AF37).setTitle('🎰 澳門最大賭場｜個人快速面板').setDescription(`${notice?`${notice}\n\n`:''}從下方選單直接開啟常用功能；不再需要記住一長串指令。\n\n🏦 金庫：**${fmt(balance(g,u))}**｜⚡ 體力：**${stamina(g,u)}/${staminaMax(g,u)}**\n🐾 同行夥伴：**${pet?petDisplayName(pet.petId,pet.nickname):'尚未設定'}**\n📍 狀態：**${status}**\n${todayBuff().icon} 今日增益：**${todayBuff().name}**\n\n需要轉帳、銀行借還款、隊伍邀請、指定搶劫目標等需要輸入對象或金額的操作，仍保留原本斜線指令，避免誤觸。`).setFooter({text:'這是你的私人面板，其他玩家無法操作'});
}
function casinoHubWalletEmbed(g,u) {
  const currentDebt=debt(g,u),credit=loanCreditProfile(g,u,currentDebt),available=Math.max(0,credit.limit-currentDebt);
  return new EmbedBuilder().setColor(0x1565C0).setTitle('🏦 金庫與信用').setDescription(`金庫餘額：**${fmt(balance(g,u))}**\n目前負債：**${fmt(currentDebt)}**\n信用評等：**${credit.rating}**\n可借額度：**${fmt(available)}**／${fmt(credit.limit)}\n\n借款、還款與轉帳需要輸入金額或收款人，請繼續使用 \`/銀行\`、\`/轉帳\`。`);
}
function casinoHubProfileEmbed(g,u) {
  const pet=activePet(g,u),team=getTeam(g,u),status=jailRemaining(g,u)?`小黑屋｜${jailText(jailRemaining(g,u))}`:hospitalRemaining(g,u)?`醫院｜${jailText(hospitalRemaining(g,u))}`:'自由行動';
  return new EmbedBuilder().setColor(0x5865F2).setTitle('🪪 我的即時狀態').setDescription(`⚡ 體力：**${stamina(g,u)}/${staminaMax(g,u)}**\n🐾 同行夥伴：**${pet?petDisplayName(pet.petId,pet.nickname):'尚未設定'}**\n👥 搶劫隊伍：**${team?`${teamDisplayName(team)}｜${team.members.length}/8 人`:'尚未加入'}**\n📍 行動狀態：**${status}**\n\n${todayBuff().icon} **${todayBuff().name}**\n${todayBuff().text}`);
}
function casinoHubSupplyEmbed(g,u) {
  const list=Object.values(shopItems).map(item=>`• **${item.name}**｜${fmt(item.price)}｜${item.fullRestore?'回滿體力':item.maxBonus?`當日上限 +${item.maxBonus}`:`回復 ${item.stamina} 體力`}`).join('\n');
  return new EmbedBuilder().setColor(0x9C27B0).setTitle('🛒 補給總覽').setDescription(`${list}\n\n目前體力：**${stamina(g,u)}/${staminaMax(g,u)}**\n購買與使用時需要選擇品項、數量，請使用 \`/補給 購買\` 或 \`/補給 使用\`。`);
}
function casinoHubInventoryEmbed(g,u) {
  const rows=db.prepare('SELECT item_id,quantity FROM inventory WHERE guild_id=? AND user_id=? AND quantity>0').all(g,u);
  const list=rows.length?rows.map(row=>`• ${shopItems[row.item_id]?.name||row.item_id} × **${row.quantity}**`).join('\n'):'背包目前是空的。';
  return new EmbedBuilder().setColor(0x795548).setTitle('🎒 我的背包').setDescription(`${list}\n\n目前體力：**${stamina(g,u)}/${staminaMax(g,u)}**`);
}
function casinoHubAssetsEmbed(g,u) {
  const rows=assetBonusRows(g,u),totalValue=rows.filter(row=>!row.temporary).reduce((sum,row)=>sum+(assetCatalog[row.asset_id]?.price||0)*row.quantity,0);
  const list=rows.slice(0,20).map(row=>{const asset=assetCatalog[row.asset_id];return `• **${asset?.name||row.asset_id}** × ${row.quantity}｜${assetBuffLabel(row.asset_id,row.buff_id)}`;}).join('\n')||'目前沒有任何房地產或載具。';
  const overflow=rows.length>20?`\n…另有 ${rows.length-20} 項收藏，請使用 \`/我的資產\` 查看完整清單。`:'';
  return new EmbedBuilder().setColor(0x1565C0).setTitle('💎 我的資產').setDescription(`${list}${overflow}\n\n永久資產原價總值：**${fmt(totalValue)}**`);
}
function casinoHubGarageEmbed(g,u) {
  const categories=['汽車','機車','飛行器','郵輪'],rows=assetBonusRows(g,u).filter(row=>categories.includes(assetCatalog[row.asset_id]?.category));
  const list=categories.map(category=>{const owned=rows.filter(row=>assetCatalog[row.asset_id]?.category===category);return owned.length?`**${category}**｜${owned.map(row=>`${assetCatalog[row.asset_id].name} × ${row.quantity}`).join('、')}`:null;}).filter(Boolean).join('\n')||'目前沒有可展示的載具。';
  return new EmbedBuilder().setColor(0x3949AB).setTitle('🏎️ 車庫與載具').setDescription(`${list}\n\n查看單一載具圖片或進行改裝，請繼續使用 \`/車庫\`、\`/停機坪\`、\`/碼頭\` 或 \`/改裝\`。`);
}
function casinoHubPayload(g,u,{embed=casinoHubOverviewEmbed(g,u),selected='home',extraComponents=[]}={}) {
  return {embeds:[embed],components:[casinoHubActionRow(u,selected),...extraComponents,casinoHubFooterRow(u)]};
}

const playerTitleChoices=[
  {name:'🐣 萌禽',value:'cute_bird'},{name:'🐶 萌犬',value:'cute_dog'},{name:'🐕 猛犬',value:'fierce_dog'},{name:'🦅 猛禽',value:'fierce_bird'},
  {name:'🐈 貓的報恩｜派彩全靠運氣',value:'cat_returns'},{name:'🐕 犬的報恩｜派彩全靠運氣',value:'dog_returns'},{name:'🔥 歐印勇者｜傳奇',value:'all_in_hero'},
  {name:'💸 地下匯兌王｜稀有',value:'transfer_mogul'},{name:'🕵️ 迷子獵人｜史詩',value:'mizi_hunter'},{name:'🔟 手滑之神｜史詩',value:'extra_zero_god'},
  {name:'🧱 塔頂之人｜史詩',value:'tower_top'},{name:'🎰 全能賭徒｜史詩',value:'casino_all_rounder'},{name:'🚓 澳門警長｜史詩',value:'macau_sheriff'},
  {name:'✈️ 天空霸主｜傳奇',value:'sky_overlord'},{name:'🐾 毛孩教父｜史詩',value:'pet_godfather'},{name:'📈 逆風之王｜傳奇',value:'comeback_king'},
  {name:'🎭 無影怪盜｜傳奇',value:'shadow_thief'},{name:'🐕‍🦺 博美指定玩具｜隱藏',value:'pomeranian_toy'},
  {name:'📸 Hao 御用攝影師｜隱藏',value:'hao_photographer'},{name:'🧹 小黑屋管家｜隱藏',value:'jail_keeper'},
  {name:'❌ 取消目前稱號',value:'clear'}
];
function stockOrderOptions(command) {
  return command
    .addStringOption(option=>option.setName('股票').setDescription('選擇虛擬股票').setRequired(true)
      .addChoices(...gameStocks.map(stock=>({name:`${stock.id}｜${stock.name}`,value:stock.id}))))
    .addIntegerOption(option=>option.setName('股數').setDescription('輸入要交易的股數').setRequired(true).setMinValue(1));
}
const commands = [
  new SlashCommandBuilder().setName('投資').setDescription('使用遊戲金幣交易三檔虛擬股票')
    .addSubcommand(s=>s.setName('行情').setDescription('查看虛擬股價、指數時間與交易狀態'))
    .addSubcommand(s=>s.setName('持股').setDescription('查看自己的股數、成本與估算市值'))
    .addSubcommand(s=>stockOrderOptions(s.setName('買入').setDescription('按目前虛擬行情買入')))
    .addSubcommand(s=>stockOrderOptions(s.setName('賣出').setDescription('按目前虛擬行情賣出'))),
  new SlashCommandBuilder().setName('玩家').setDescription('統一查看金庫、資料、生涯、成就、造型、網頁遊戲與稱號')
    .addSubcommand(s=>s.setName('金庫').setDescription('查看自己或其他玩家的金幣').addUserOption(o=>o.setName('玩家').setDescription('預設為自己')))
    .addSubcommand(s=>s.setName('資料').setDescription('查看類似 Tatsu 的玩家資料卡').addUserOption(o=>o.setName('玩家').setDescription('預設為自己')))
    .addSubcommand(s=>s.setName('生涯').setDescription('開啟每日、每週賭城合約與城市區域聲望'))
    .addSubcommand(s=>s.setName('成就').setDescription('查看自己或其他玩家的成就進度').addUserOption(o=>o.setName('玩家').setDescription('預設為自己')))
    .addSubcommand(s=>s.setName('造型').setDescription('選擇角色與管理員發布的完整造型'))
    .addSubcommand(s=>s.setName('遊戲').setDescription('開啟網頁遊戲大廳與個人經營總覽'))
    .addSubcommand(s=>s.setName('搶劫').setDescription('查看每週行動委託、當日完成狀態與階段獎勵'))
    .addSubcommand(s=>s.setName('稱號').setDescription('裝備由成就解鎖的個人稱號').addStringOption(o=>o.setName('選擇').setDescription('選擇已解鎖的稱號').setRequired(true).addChoices(...playerTitleChoices))),
  new SlashCommandBuilder().setName('轉帳').setDescription('轉帳金幣給其他玩家（收取 2% 手續費）')
    .addUserOption(o=>o.setName('收款人').setDescription('選擇要收款的玩家').setRequired(true))
    .addIntegerOption(o=>o.setName('金額').setDescription('輸入轉帳本金，手續費另計').setRequired(true).setMinValue(1).setAutocomplete(true)),
  new SlashCommandBuilder().setName('銀行').setDescription('查詢、借款或償還虛擬金幣')
    .addSubcommand(s=>s.setName('查詢').setDescription('查看金庫、負債與可借額度'))
    .addSubcommand(s=>s.setName('借款').setDescription('依個人核貸額度向銀行借入虛擬金幣').addIntegerOption(o=>o.setName('金額').setDescription('最高依個人額度核貸，上限 1 億').setRequired(true).setMinValue(1).setMaxValue(LOAN_LIMIT).setAutocomplete(true)))
    .addSubcommand(s=>s.setName('還款').setDescription('償還銀行負債').addIntegerOption(o=>o.setName('金額').setDescription('從建議下拉選擇或輸入還款金額').setRequired(true).setMinValue(1).setMaxValue(LOAN_LIMIT).setAutocomplete(true))),
  new SlashCommandBuilder().setName('日常').setDescription('統一領取每日獎勵、查看增益與管理體力')
    .addSubcommand(s=>s.setName('領取').setDescription('領取每日獎勵（週日雙倍）'))
    .addSubcommand(s=>s.setName('增益').setDescription('查看週一到週日的輪替增益'))
    .addSubcommand(s=>s.setName('體力').setDescription('查看今日剩餘體力'))
    .addSubcommand(s=>s.setName('回體力').setDescription('每天免費一次將目前體力恢復至上限')),
  new SlashCommandBuilder().setName('補給').setDescription('統一查看商城、背包、購買與使用補給品')
    .addSubcommand(s=>s.setName('商城').setDescription('查看可購買的食物與飲料'))
    .addSubcommand(s=>s.setName('背包').setDescription('查看持有的食物與飲料'))
    .addSubcommand(s=>s.setName('購買').setDescription('從商城購買恢復體力的物品')
      .addStringOption(o=>o.setName('商品').setDescription('選擇商品').setRequired(true).addChoices(...Object.entries(shopItems).map(([value,item])=>({name:`${item.name}｜${item.price} 金幣｜${shopItemEffectLabel(item)}`,value}))))
      .addIntegerOption(o=>o.setName('數量').setDescription('下拉選擇購買數量，未填寫時預設為 1').setMinValue(1).setMaxValue(20).addChoices(...integerChoiceOptions(20))))
    .addSubcommand(s=>s.setName('使用').setDescription('使用背包中的食物或飲料')
      .addStringOption(o=>o.setName('商品').setDescription('選擇商品').setRequired(true).addChoices(...Object.entries(shopItems).map(([value,item])=>({name:`${item.name}｜${shopItemEffectLabel(item)}`,value}))))
      .addIntegerOption(o=>o.setName('數量').setDescription('下拉選擇使用數量').setRequired(true).setMinValue(1).setMaxValue(20).addChoices(...integerChoiceOptions(20)))),
  new SlashCommandBuilder().setName('寵物').setDescription('統一開啟寵物商店與管理自己的寵物')
    .addSubcommand(s=>s.setName('商店').setDescription('領養陪伴寵物或購買寵物用品'))
    .addSubcommand(s=>s.setName('我的').setDescription('查看、切換與照顧自己的寵物夥伴')),
  new SlashCommandBuilder().setName('汽車盲盒').setDescription('選擇七種不同價格、車款與稀有度的汽車盲盒')
    .addStringOption(o=>o.setName('車包').setDescription('選擇要開啟的汽車盲盒').addChoices(...blindBoxPackChoices))
    .addIntegerOption(o=>o.setName('數量').setDescription('下拉選擇購買數量，未填寫時預設為 1').setMinValue(1).setMaxValue(10).addChoices(...integerChoiceOptions(10))),
  new SlashCommandBuilder().setName('汽車盲盒內容').setDescription('查看指定車包內的所有車款、圖片、機率與增益')
    .addStringOption(o=>o.setName('車包').setDescription('選擇要查看的汽車盲盒').addChoices(...blindBoxPackChoices)),
  new SlashCommandBuilder().setName('資產商城').setDescription('開啟私人互動資產商城，瀏覽並安全購買資產'),
  new SlashCommandBuilder().setName('我的資產').setDescription('查看玩家擁有的房地產與載具').addUserOption(o=>o.setName('玩家').setDescription('預設為自己')),
  new SlashCommandBuilder().setName('房地產').setDescription('經營公寓、商辦與飯店，管理租金、維護與升級'),
  new SlashCommandBuilder().setName('藏身處').setDescription('將現有房地產設為藏身處並進行高階升級'),
  new SlashCommandBuilder().setName('交通事業').setDescription('統一管理機場、火車站、客運站與貨運站事業'),
  new SlashCommandBuilder().setName('車庫').setDescription('查看自己的汽車、機車與資產增益')
    .addStringOption(o=>o.setName('展示').setDescription('輸入名稱搜尋車輛').setAutocomplete(true)),
  new SlashCommandBuilder().setName('改裝').setDescription('開啟車庫改裝選單並即時合成預覽')
    .addStringOption(o=>o.setName('車輛').setDescription('可選；未指定時自動開啟已完成素材的車輛').setAutocomplete(true)),
  new SlashCommandBuilder().setName('停機坪').setDescription('查看自己的飛行器與資產增益')
    .addStringOption(o=>o.setName('展示').setDescription('輸入名稱搜尋飛行器').setAutocomplete(true)),
  new SlashCommandBuilder().setName('碼頭').setDescription('查看自己的遊艇、郵輪與資產增益')
    .addStringOption(o=>o.setName('展示').setDescription('輸入名稱搜尋船隻').setAutocomplete(true)),
  new SlashCommandBuilder().setName('資產交易').setDescription('向另一位玩家出售資產')
    .addUserOption(o=>o.setName('買家').setDescription('收到交易邀請的玩家').setRequired(true))
    .addStringOption(o=>o.setName('資產').setDescription('輸入名稱搜尋要出售的資產').setRequired(true).setAutocomplete(true))
    .addIntegerOption(o=>o.setName('數量').setDescription('下拉選擇出售數量').setRequired(true).setMinValue(1).setMaxValue(10).addChoices(...integerChoiceOptions(10)))
    .addIntegerOption(o=>o.setName('價格').setDescription('從建議下拉選擇或輸入整筆交易價格').setRequired(true).setMinValue(1).setMaxValue(100000000).setAutocomplete(true)),
  batchAssetOptions(new SlashCommandBuilder().setName('批量出售').setDescription('將多項資產以整筆價格出售給指定玩家')
    .addUserOption(option=>option.setName('買家').setDescription('收到交易邀請的玩家').setRequired(true))
    .addIntegerOption(option=>option.setName('價格').setDescription('整筆交易價格').setRequired(true).setMinValue(1).setMaxValue(100000000))),
  new SlashCommandBuilder().setName('黑市拍賣').setDescription('匿名刊登、密封出價與警方監控下的玩家資產拍賣')
    .addSubcommand(s=>s.setName('刊登').setDescription('匿名刊登自己的資產，設定最低競標額與隱藏保留價')
      .addStringOption(o=>o.setName('資產').setDescription('輸入名稱搜尋要刊登的資產').setRequired(true).setAutocomplete(true))
      .addIntegerOption(o=>o.setName('最低競標').setDescription('公開顯示的最低密封出價').setRequired(true).setMinValue(BLACK_MARKET_MIN_BID).setMaxValue(100000000).setAutocomplete(true))
      .addIntegerOption(o=>o.setName('保留價').setDescription('不公開；未達此價格即流標退回').setRequired(true).setMinValue(BLACK_MARKET_MIN_BID).setMaxValue(100000000).setAutocomplete(true))
      .addIntegerOption(o=>o.setName('數量').setDescription('下拉選擇刊登數量，未填寫時預設為 1').setMinValue(1).setMaxValue(10).addChoices(...integerChoiceOptions(10))))
    .addSubcommand(s=>s.setName('查看').setDescription('查看黑市拍賣品；不公開賣家、出價者與最高出價')
      .addIntegerOption(o=>o.setName('編號').setDescription('從下拉選擇拍賣品').setRequired(true).setMinValue(1).setAutocomplete(true)))
    .addSubcommand(s=>s.setName('競標').setDescription('提交或提高自己的密封出價')
      .addIntegerOption(o=>o.setName('編號').setDescription('拍賣品編號').setRequired(true).setMinValue(1).setAutocomplete(true))
      .addIntegerOption(o=>o.setName('金額').setDescription('你的密封出價；其他玩家與賣家都看不到').setRequired(true).setMinValue(BLACK_MARKET_MIN_BID).setMaxValue(100000000).setAutocomplete(true)))
    .addSubcommand(s=>s.setName('取消').setDescription('取消尚未收到任何競標的匿名刊登')
      .addIntegerOption(o=>o.setName('編號').setDescription('自己的拍賣編號').setRequired(true).setMinValue(1).setAutocomplete(true)))
    .addSubcommand(s=>s.setName('我的').setDescription('查看自己的匿名刊登與密封出價')),
  new SlashCommandBuilder().setName('回收廠').setDescription('把不要的載具壓成廢鐵，確認後返還原價 30%')
    .addStringOption(o=>o.setName('載具').setDescription('輸入名稱搜尋要回收的載具').setRequired(true).setAutocomplete(true))
    .addIntegerOption(o=>o.setName('數量').setDescription('下拉選擇回收數量，未填寫時預設為 1').setMinValue(1).setMaxValue(10).addChoices(...integerChoiceOptions(10))),
  new SlashCommandBuilder().setName('世界首領').setDescription('挑戰全伺服器共享生命值的世界首領'),
  new SlashCommandBuilder().setName('玩法').setDescription('快速查看賭場玩法與常用指令'),
  new SlashCommandBuilder().setName('賭場寶庫').setDescription('查看玩家消費累積的賭場中央寶庫'),
  new SlashCommandBuilder().setName('隊伍').setDescription('建立與管理搶銀行隊伍')
    .addSubcommand(s=>s.setName('建立').setDescription('建立一支新隊伍').addStringOption(o=>o.setName('名稱').setDescription('選填，自訂隊伍名稱').setMinLength(1).setMaxLength(30)))
    .addSubcommand(s=>s.setName('邀請').setDescription('邀請玩家加入隊伍').addUserOption(o=>o.setName('玩家').setDescription('受邀玩家').setRequired(true)))
    .addSubcommand(s=>s.setName('查看').setDescription('查看目前隊伍'))
    .addSubcommand(s=>s.setName('離開').setDescription('離開目前隊伍'))
    .addSubcommand(s=>s.setName('解散').setDescription('隊長解散隊伍')),
  new SlashCommandBuilder().setName('團隊搶銀行').setDescription('隊伍完成準備與逃跑計畫後搶劫銀行')
    .addStringOption(o=>o.setName('銀行').setDescription('選擇目標銀行').setRequired(true).addChoices(
      ...Object.entries(heistBanks).map(([value,bank])=>({name:bank.sundayOnly?`${bank.name}｜成功取得寶庫 ${Math.round(CASINO_VAULT_LOOT_RATE*100)}%`:bank.highStake?`${bank.name}｜${bank.minMembers}人｜準備費 ${bank.prepFee}｜獎池 ${bank.reward}`:`${bank.name}｜基礎 ${bank.baseChance}%｜獎池 ${bank.reward}`,value}))))
    .addStringOption(o=>o.setName('地圖').setDescription('選擇本次搶劫地圖').setRequired(true).addChoices(
      ...Object.entries(heistMaps).map(([value,map])=>({name:`${map.name}｜成功率 ${map.chance>=0?'+':''}${map.chance}%｜收益 ×${map.rewardMultiplier}`,value})))),
  new SlashCommandBuilder().setName('賞金獵人').setDescription('查看通緝犯、接取警方懸賞並追捕搶劫成功的玩家')
    .addSubcommand(s=>s.setName('通緝榜').setDescription('查看目前可接取的警方懸賞'))
    .addSubcommand(s=>s.setName('追捕').setDescription('使用自己的槍枝與彈藥追捕一名通緝犯')
      .addUserOption(o=>o.setName('目標').setDescription('要追捕的通緝犯').setRequired(true))
      .addStringOption(o=>o.setName('武器').setDescription('只顯示你持有且有彈藥的槍枝').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s=>s.setName('我的狀態').setDescription('查看自己的通緝值、警方懸賞與追捕冷卻')),
  new SlashCommandBuilder().setName('銀行情報').setDescription('查看今日與明日大量入金銀行'),
  new SlashCommandBuilder().setName('減刑').setDescription('選擇迷子的調教方案以縮短或解除刑期')
    .addStringOption(o=>o.setName('方式').setDescription('選擇減刑方式').setRequired(true).addChoices(
      {name:'⏳ 出賣肉體｜20 體力，剩餘刑期減半',value:'half'},
      {name:'🔓 迷子的肉體調教｜消耗目前所有體力，立即出獄',value:'full'})),
  new SlashCommandBuilder().setName('救援同伴').setDescription('嘗試救出被關在迷子小黑屋的隊友')
    .addUserOption(o=>o.setName('玩家').setDescription('要救援的隊伍同伴').setRequired(true))
    .addStringOption(o=>o.setName('方法').setDescription('選擇救援方式').setRequired(true).addChoices(
      {name:'🥊 正面硬剛（35%）',value:'force'},{name:'💋 色誘迷子（50%）',value:'seduce'},{name:'📸 女僕照交換（必定成功）',value:'photo'})),
  new SlashCommandBuilder().setName('賺錢').setDescription('選擇工作或其他賺錢方式').addStringOption(o=>o.setName('工作').setDescription('選擇賺錢方式').setRequired(true)
    .addChoices(
      {name:'🍽️ 餐廳洗盤子（+100）',value:'dishes'},
      {name:'🛁 幫 Hao 搓背（+500）',value:'hao'},
      {name:'🗑️ 幫迷子倒垃圾（+500）',value:'trash'},
      {name:'🧱 幫 K 老搬磚（+800）',value:'move_bricks'},
      {name:'🧹 幫迷子打掃小黑屋（+600）',value:'clean_jail'},
      {name:'🚕 開計程車（+750）',value:'taxi'},
      {name:'🛵 送外送（+650）',value:'delivery'},
      {name:'📸 幫 Hao 拍女僕寫真（+1,200）',value:'maid_photos'},
      {name:'🗑️ 路邊撿垃圾（+900）',value:'street_cleanup'},
      {name:'🛁 幫寵物洗澡（+1,500）',value:'pet_bath'},
      {name:'🌿 公園園藝（+1,100）',value:'park_gardening'},
      {name:'🏮 夜市收攤（+1,300）',value:'night_market_cleanup'},
      {name:'🛒 社區代購（+1,400）',value:'grocery_errand'},
      {name:'🧽 幫 K 佬洗車（+12,000｜10% 刮傷賠 20,000）',value:'k_car_wash'},
      {name:'📦 運輸神秘粉末（非法工作）',value:'mystery_powder'},
      {name:'🏚️ 闖空門（可指定玩家）',value:'burglary'},
      {name:'🏗️ 偷鋼筋去賣（30% 成功；失敗罰款 2,000）',value:'rebar'},
      {name:'⚡ 剪電線去賣（30% 成功；失敗罰款 2,000）',value:'wire'},
      {name:'🏦 搶銀行（基礎成功率依伺服器設定，失敗關 8 分鐘）',value:'robbery'}))
    .addUserOption(o=>o.setName('目標').setDescription('闖空門時可指定玩家；未指定則直接尋找無人住宅').setRequired(false)),
  new SlashCommandBuilder().setName('稱號設定').setDescription('管理員設定玩家資料卡稱號').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o=>o.setName('玩家').setDescription('目標玩家').setRequired(true))
    .addStringOption(o=>o.setName('稱號').setDescription('輸入名稱搜尋特殊稱號').setRequired(true).setAutocomplete(true)),
  new SlashCommandBuilder().setName('造型後台').setDescription('管理員上傳並管理每名角色的完整造型').setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('搶劫公告頻道').setDescription('管理員設定搶劫成功與週日寶庫情報頻道').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(o=>o.setName('頻道').setDescription('單人或團隊搶劫成功時發布公告的頻道').setRequired(true).addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement)),
  new SlashCommandBuilder().setName('單人搶劫機率').setDescription('管理員設定單人搶銀行的基礎成功率').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption(o=>o.setName('機率').setDescription('設定 1～100 的基礎成功百分比').setRequired(true).setMinValue(1).setMaxValue(100)),
  new SlashCommandBuilder().setName('資產調整').setDescription('管理員給予或刪除玩家資產').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o=>o.setName('玩家').setDescription('目標玩家').setRequired(true))
    .addStringOption(o=>o.setName('操作').setDescription('給予或刪除資產').setRequired(true).addChoices(
      {name:'➕ 給予資產',value:'grant'},{name:'➖ 刪除資產',value:'remove'}))
    .addStringOption(o=>o.setName('資產').setDescription('輸入名稱搜尋資產').setRequired(true).setAutocomplete(true))
    .addIntegerOption(o=>o.setName('數量').setDescription('從建議下拉選擇或輸入調整數量').setRequired(true).setMinValue(1).setMaxValue(100).setAutocomplete(true))
    .addStringOption(o=>o.setName('原因').setDescription('管理紀錄原因').setRequired(true).setMaxLength(200)),
  batchAssetOptions(new SlashCommandBuilder().setName('批量刪除資產').setDescription('管理員確認後一次刪除多項玩家資產').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(option=>option.setName('玩家').setDescription('目標玩家').setRequired(true))
    .addStringOption(option=>option.setName('原因').setDescription('管理紀錄原因').setRequired(true).setMaxLength(200))),
  new SlashCommandBuilder().setName('金幣調整').setDescription('管理員增加或扣除玩家金幣').setDefaultMemberPermissions(PermissionFlagsBits.Administrator).addUserOption(o=>o.setName('玩家').setDescription('目標玩家').setRequired(true)).addIntegerOption(o=>o.setName('數量').setDescription('從建議下拉選擇或輸入正負數量').setRequired(true).setAutocomplete(true)).addStringOption(o=>o.setName('原因').setDescription('帳務紀錄原因').setRequired(true)),
  new SlashCommandBuilder().setName('管理員入金').setDescription('管理員手動分配金幣至賭場中央寶庫').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption(o=>o.setName('數量').setDescription('要存入賭場中央寶庫的金幣數量').setRequired(true).setMinValue(1))
    .addStringOption(o=>o.setName('原因').setDescription('本次入金的帳務紀錄原因').setRequired(true).setMaxLength(200)),
  new SlashCommandBuilder().setName('帳務紀錄').setDescription('管理員查看玩家最近帳務').setDefaultMemberPermissions(PermissionFlagsBits.Administrator).addUserOption(o=>o.setName('玩家').setDescription('目標玩家').setRequired(true)),
  new SlashCommandBuilder().setName('經濟監控').setDescription('管理員查看金幣供給、銷毀、負債與集中度').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
].map(c=>c.toJSON());

if(process.env.COMMAND_BUILD_ONLY==='1') {
  console.log(`Discord command definitions valid: ${commands.length}`);
  process.exit(0);
}
const rest = new REST({version:'10'}).setToken(TOKEN);
await rest.put(GUILD_ID ? Routes.applicationGuildCommands(CLIENT_ID,GUILD_ID) : Routes.applicationCommands(CLIENT_ID), {body:commands});
const client = new Client({intents:[GatewayIntentBits.Guilds]});
const gamblerRoleCache=new Map();
async function ensureGamblerRole(guild) {
  const cachedId=gamblerRoleCache.get(guild.id),cachedRole=cachedId&&guild.roles.cache.get(cachedId);
  if(cachedRole) return cachedRole;
  const me=guild.members.me||await guild.members.fetchMe();
  if(!me.permissions.has(PermissionFlagsBits.ManageRoles)) throw new Error('機器人缺少「管理身分組」權限');
  let role=guild.roles.cache.find(candidate=>candidate.name===GAMBLER_ROLE_NAME);
  if(!role) role=await guild.roles.create({name:GAMBLER_ROLE_NAME,reason:'Casino player role'});
  if(!role.editable) throw new Error('「'+GAMBLER_ROLE_NAME+'」的階級必須低於機器人');
  gamblerRoleCache.set(guild.id,role.id);
  return role;
}
async function grantGamblerRole(guild,userId,member=null) {
  if(!guild||!userId) return false;
  const role=await ensureGamblerRole(guild);
  const target=member&&typeof member.roles?.add==='function'?member:await guild.members.fetch(userId).catch(()=>null);
  if(!target||target.user?.bot||target.roles.cache.has(role.id)) return false;
  await target.roles.add(role,'Casino player status');
  return true;
}
async function grantGamblerRoleForInteraction(i) {
  return grantGamblerRole(i.guild,i.user.id,i.member);
}
async function syncGamblerRoles() {
  for(const guild of client.guilds.cache.values()) {
    const rows=db.prepare('SELECT DISTINCT user_id FROM wallets WHERE guild_id=?').all(guild.id);
    if(!rows.length) continue;
    try { await ensureGamblerRole(guild); }
    catch(error) {
      console.error('賭徒身分組同步無法啟動 guild='+guild.id+': '+error.message);
      continue;
    }
    let granted=0;
    for(const row of rows) {
      try { if(await grantGamblerRole(guild,row.user_id)) granted++; }
      catch(error) { console.error('賭徒身分組補發失敗 guild='+guild.id+' user='+row.user_id+': '+error.message); }
    }
    console.log('賭徒身分組同步完成 guild='+guild.id+' players='+rows.length+' granted='+granted);
  }
}
async function announceHeistSuccess(guildId,embed) {
  const setting=db.prepare('SELECT channel_id FROM heist_announcement_channels WHERE guild_id=?').get(guildId);
  if(!setting) return false;
  try {
    const channel=await client.channels.fetch(setting.channel_id);
    if(!channel?.isTextBased() || typeof channel.send!=='function') throw new Error('設定的頻道不是可發送訊息的文字頻道');
    const message=await channel.send({embeds:[embed.setTimestamp().setFooter({text:'搶劫成功自動公告'})]});
    if(channel.type===ChannelType.GuildAnnouncement) {
      try { await message.crosspost(); }
      catch(e) { console.error(`搶劫公告發布失敗 guild=${guildId}: ${e.message}`); }
    }
    return true;
  } catch(e) {
    console.error(`搶劫成功公告傳送失敗 guild=${guildId} channel=${setting.channel_id}: ${e.message}`);
    return false;
  }
}
client.on('error',error=>console.error('Discord client error:',error));
process.on('unhandledRejection',error=>console.error('Unhandled promise rejection:',error));
const daily = new Map();
async function handleWorldBossInteraction(i) {
  try {
    await i.deferUpdate();
  } catch(error) {
    console.error(`世界首領互動確認失敗 guild=${i.guildId} user=${i.user.id}: ${error.message}`);
    return;
  }
  try {
    let notice='';
    if(i.customId==='world_boss_attack') {
      const result=worldBossAttack(i.guildId,i.user.id);
      notice=result.defeated
        ? `🏆 **${i.user.username}** 完成最後一擊！世界首領已被討伐，已從賭場中央寶庫發放 **${fmt(result.payoutPool)}** 給所有參戰者。`
        : `${result.critical?'💥 暴擊！':'⚔️ 命中！'} 本次造成 **${fmt(result.damage)}** 傷害，消耗 ${WORLD_BOSS_STAMINA_COST} 體力。`;
    }
    const boss=worldBossForGuild(i.guildId);
    return i.editReply(worldBossPayload(i.guildId,i.user.id,boss,notice));
  } catch(error) {
    console.error(`世界首領互動處理失敗 guild=${i.guildId} user=${i.user.id}: ${error.stack||error.message}`);
    return i.editReply({content:`⚠️ 世界首領更新失敗：${error.message}`,embeds:[],components:[],attachments:[]}).catch(()=>null);
  }
}

async function handleCareerInteraction(i) {
  const [,ownerId,slot]=i.customId.split(':');
  if(i.user.id!==ownerId) return i.reply({content:'這是其他玩家的賭城生涯面板，請使用 `/玩家 生涯` 開啟自己的合約中心。',ephemeral:true});
  try {
    await i.deferUpdate();
    if(i.customId.startsWith('career_home:')) return i.editReply({embeds:[careerHomeEmbed(i.guildId,ownerId)],components:careerHomeComponents(i.guildId,ownerId)});
    if(i.customId.startsWith('career_contract:')) {
      const selectedSlot=i.values[0];
      return i.editReply({embeds:[careerDetailEmbed(i.guildId,ownerId,selectedSlot)],components:careerDetailComponents(i.guildId,ownerId,selectedSlot)});
    }
    if(i.customId.startsWith('career_asset:')) {
      selectCareerAsset(i.guildId,ownerId,slot,i.values[0]);
      return i.editReply({embeds:[careerDetailEmbed(i.guildId,ownerId,slot,'✅ 合約配置已更新。')],components:careerDetailComponents(i.guildId,ownerId,slot)});
    }
    if(i.customId.startsWith('career_execute:')) {
      const result=completeCareerContract(i.guildId,ownerId,slot);
      const notice=result.success
        ? `✅ **${result.contract.name}完成！** 成功率 ${result.chance}%，獲得 **${fmt(result.reward)}** 金幣與 **${result.reputation}** 聲望；支付保證金 ${fmt(result.fee)}、消耗 ${result.chargedStamina} 體力。`
        : `❌ **${result.contract.name}失敗。** 本次成功率 ${result.chance}%，保證金 ${fmt(result.fee)} 已銷毀、消耗 ${result.chargedStamina} 體力；仍獲得 **${result.reputation}** 聲望。`;
      return i.editReply({embeds:[careerHomeEmbed(i.guildId,ownerId,notice)],components:careerHomeComponents(i.guildId,ownerId)});
    }
  } catch(error) {
    console.error(`賭城生涯互動失敗 guild=${i.guildId} user=${i.user.id}: ${error.stack||error.message}`);
    return i.editReply({embeds:[careerHomeEmbed(i.guildId,ownerId,`⚠️ ${error.message}`)],components:careerHomeComponents(i.guildId,ownerId)}).catch(()=>null);
  }
}

async function handleInteraction(i) {
  touchTransportPanelInteraction(i);
  if(i.isButton()&&['world_boss_attack','world_boss_refresh'].includes(i.customId)&&i.guildId) return handleWorldBossInteraction(i);
  if((i.isButton()||i.isStringSelectMenu())&&i.customId.startsWith('career_')&&i.guildId) return handleCareerInteraction(i);
  if((i.isButton()||i.isStringSelectMenu())&&i.customId.startsWith('appearance_')&&i.guildId) return handleDiscordAppearanceInteraction(i);
  if(i.isAutocomplete()) {
    const focused=i.options.getFocused(true),query=String(focused.value||'').trim().toLowerCase();
    if(i.commandName==='稱號設定'&&focused.name==='稱號') {
      const entries=[...Object.entries(profileTitles),['clear','❌ 清除特殊稱號']];
      return i.respond(entries
        .filter(([value,name])=>!query||value.toLowerCase().includes(query)||name.toLowerCase().includes(query))
        .slice(0,25)
        .map(([value,name])=>({name,value})));
    }
    if(i.commandName==='黑市拍賣'&&focused.name==='編號') {
      if(!i.guildId) return i.respond([]);
      const auctions=db.prepare("SELECT id,asset_id,quantity,minimum_bid,seller_id FROM black_market_auctions WHERE guild_id=? AND status='active' ORDER BY id DESC LIMIT 25").all(i.guildId);
      return i.respond(auctions
        .filter(row=>!query||String(row.id).includes(query)||(assetCatalog[row.asset_id]?.name||'').toLowerCase().includes(query))
        .slice(0,25)
        .map(row=>({name:`#${row.id}｜${assetCatalog[row.asset_id]?.name||row.asset_id} ×${row.quantity}｜最低 ${Number(row.minimum_bid).toLocaleString('zh-TW')}`.slice(0,100),value:Number(row.id)})));
    }
    if(i.commandName==='賞金獵人'&&focused.name==='武器') {
      if(!i.guildId) return i.respond([]);
      return i.respond(bountyHunterWeapons(i.guildId,i.user.id)
        .filter(({weaponId,weapon})=>!query||weaponId.includes(query)||weapon.name.toLowerCase().includes(query))
        .slice(0,25)
        .map(({weaponId,weapon})=>({name:`${weapon.name}｜警方火力 +${weapon.police}｜${assetCatalog[weapon.ammoId]?.name||'通用子彈'}`.slice(0,100),value:weaponId})));
    }
    const numericFields=['金額','價格','售價','最低競標','保留價','數量','幸運號碼'];
    if(numericFields.includes(focused.name)) {
      let values=[];
      if(focused.name==='幸運號碼') values=Array.from({length:49},(_,index)=>index+1);
      else if(focused.name==='金額'&&i.commandName==='銀行'&&i.guildId) {
        const action=i.options.getSubcommand(false),currentDebt=debt(i.guildId,i.user.id);
        const upper=action==='還款'
          ? Math.min(currentDebt,balance(i.guildId,i.user.id))
          : Math.max(0,loanCreditProfile(i.guildId,i.user.id,currentDebt).limit-currentDebt);
        values=[1000,5000,10000,25000,50000,100000,250000,500000,1_000_000,5_000_000,10_000_000,25_000_000,50_000_000,upper]
          .filter(value=>value>0&&value<=upper);
      }
      else if(focused.name==='金額') values=[1000,5000,10000,25000,50000,100000,250000,500000];
      else if(['價格','售價','最低競標','保留價'].includes(focused.name)) values=[10000,25000,50000,100000,250000,500000,1000000,5000000,10000000];
      else if(i.commandName==='金幣調整') values=[-100000,-50000,-10000,-5000,-1000,1000,5000,10000,50000,100000];
      else values=[1,2,5,10,20,50,100];
      return i.respond([...new Set(values)]
        .filter(value=>!query||String(value).includes(query))
        .slice(0,25)
        .map(value=>({name:`${value<0?'扣除':'選擇'} ${Math.abs(value).toLocaleString('zh-TW')}`,value})));
    }
    if(!['資產交易','黑市拍賣','回收廠','車庫','改裝','停機坪','碼頭','資產調整','批量出售','批量刪除資產'].includes(i.commandName)) return i.respond([]);
    let entries=Object.entries(assetCatalog);
    if(['資產交易','黑市拍賣'].includes(i.commandName)&&i.guildId) {
      const owned=new Set(assetsOf(i.guildId,i.user.id).map(row=>row.asset_id));
      entries=entries.filter(([assetId])=>owned.has(assetId));
    }
    if(['批量出售','批量刪除資產'].includes(i.commandName)) {
      const selling=i.commandName==='批量出售';
      // Autocomplete includes the selected user ID, but may omit resolved users.
      const targetId=selling?i.user.id:i.options.get('玩家')?.value;
      if(!i.guildId||!targetId||(!selling&&!i.memberPermissions?.has(PermissionFlagsBits.Administrator))) return i.respond([]);
      const owned=new Set(assetsOf(i.guildId,targetId).map(row=>row.asset_id));
      const selected=batchAssetSlots.map(slot=>`資產${slot}`).filter(name=>name!==focused.name).map(name=>i.options.getString(name));
      entries=entries.filter(([assetId,asset])=>owned.has(assetId)&&!selected.includes(assetId)&&(!selling||!asset.nonTransferable));
    }
    if(i.commandName==='回收廠'&&i.guildId) {
      const owned=new Set(assetsOf(i.guildId,i.user.id).map(row=>row.asset_id));
      entries=entries.filter(([assetId,asset])=>owned.has(assetId)&&vehicleAssetCategories.has(asset.category));
    }
    if(i.commandName==='資產調整'&&i.guildId&&i.options.getString('操作')==='remove') {
      const target=i.options.getUser('玩家');
      if(target) {
        const owned=new Set(assetsOf(i.guildId,target.id).map(row=>row.asset_id));
        entries=entries.filter(([assetId])=>owned.has(assetId));
      }
    }
    if(['車庫','改裝','停機坪','碼頭'].includes(i.commandName)&&i.guildId) {
      const categories=['車庫','改裝'].includes(i.commandName)?['汽車','機車']:i.commandName==='停機坪'?['飛行器']:['郵輪'];
      const owned=new Set(assetsOf(i.guildId,i.user.id).map(row=>row.asset_id));
      entries=entries.filter(([assetId,asset])=>owned.has(assetId)&&categories.includes(asset.category));
      if(i.commandName==='改裝') entries=entries.filter(([assetId])=>vehicleHasVisualMods(assetId));
    }
    const choices=entries.filter(([assetId,asset])=>!query||assetId.includes(query)||asset.name.toLowerCase().includes(query))
      .slice(0,25).map(([value,asset])=>({name:`${asset.name}｜${fmt(asset.price)} 金幣`,value}));
    return i.respond(choices);
  }
  if(i.isButton()&&i.customId.startsWith('mini_game_feature:')&&i.guildId) {
    const [,ownerId,gameId]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 請使用自己的 `/玩法` 選單。',ephemeral:true});
    const game=miniGameCatalog.find(entry=>entry.id===gameId);
    if(!game) return i.reply({content:'⚠️ 找不到這款小遊戲。',ephemeral:true});
    if(game.setup==='direct') return handleInteraction(miniGameProxyInteraction(i,game.command,{}));
    return i.showModal(miniGameSetupModal(ownerId,game));
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('mini_game_select:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 請使用自己的 `/玩法` 選單。',ephemeral:true});
    const game=miniGameCatalog.find(entry=>entry.id===i.values[0]);
    if(!game) return i.reply({content:'⚠️ 找不到這款小遊戲。',ephemeral:true});
    if(game.setup==='direct') return handleInteraction(miniGameProxyInteraction(i,game.command,{}));
    return i.showModal(miniGameSetupModal(ownerId,game));
  }
  if(i.isModalSubmit()&&i.customId.startsWith('mini_game_setup:')&&i.guildId) {
    const [,ownerId,gameId]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 這不是你的遊戲設定視窗。',ephemeral:true});
    const game=miniGameCatalog.find(entry=>entry.id===gameId);
    if(!game) return i.reply({content:'⚠️ 找不到這款小遊戲。',ephemeral:true});
    try {
      const values=miniGameBetValues(i.fields.getTextInputValue('bet'));
      if(game.setup==='pvp') {
        const opponentInput=i.fields.getTextInputValue('opponent'),opponentId=opponentInput.match(/\d{17,20}/)?.[0];
        if(!opponentId) throw new Error('請輸入有效的對手 Discord ID，或在欄位中提及玩家');
        values.對手=await client.users.fetch(opponentId);
      } else if(game.setup==='horse') {
        const horse=Number(i.fields.getTextInputValue('horse').trim());
        if(!Number.isInteger(horse)||horse<1||horse>4) throw new Error('馬匹只能輸入 1、2、3 或 4');
        values.馬匹=horse;
      } else if(game.setup==='lottery') {
        const luckyNumber=Number(i.fields.getTextInputValue('lucky_number').trim());
        if(!Number.isInteger(luckyNumber)||luckyNumber<1||luckyNumber>49) throw new Error('幸運號碼必須是 1～49 的整數');
        values.幸運號碼=luckyNumber;
      } else if(game.setup==='bingo') {
        values.號碼=i.fields.getTextInputValue('bingo_numbers').trim();
      }
      return handleInteraction(miniGameProxyInteraction(i,game.command,values));
    } catch(error) {
      return i.reply({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('target_shooting_weapon:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=targetShootingSessions.get(token),weaponId=i.values[0];
    if(!session||session.guildId!==i.guildId||session.resolved||session.started) return i.reply({content:'⚠️ 這次靶場訓練已經失效，請重新使用 `/玩法`。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟靶場訓練的玩家可以選擇槍枝。',ephemeral:true});
    if(!session.weapons.some(weapon=>weapon.weaponId===weaponId)) return i.reply({content:'⚠️ 只能選擇本次列表中的槍枝。',ephemeral:true});
    session.weaponId=weaponId;
    return i.update({embeds:[targetShootingEmbed(session,'✅ 已更換槍枝，確認後即可開始。')],components:targetShootingRows(session)});
  }
  if(i.isButton()&&i.customId.startsWith('target_shooting_cancel:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=targetShootingSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次靶場訓練已經失效。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟靶場訓練的玩家可以取消。',ephemeral:true});
    targetShootingSessions.delete(token);
    return i.update({content:'✅ 已取消本次靶場訓練，未消耗體力。',embeds:[],components:[]});
  }
  if(i.isButton()&&i.customId.startsWith('target_shooting_start:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=targetShootingSessions.get(token);
    if(!session||session.guildId!==i.guildId||session.resolved) return i.reply({content:'⚠️ 這次靶場訓練已經失效，請重新使用 `/玩法`。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟靶場訓練的玩家可以開始。',ephemeral:true});
    const remaining=targetShootingCooldownRemaining(i.guildId,i.user.id);
    if(remaining>0) return i.reply({content:`⚠️ 靶場訓練冷卻中，還要 ${targetShootingCooldownText(remaining)}。`,ephemeral:true});
    if(jailRemaining(i.guildId,i.user.id)||hospitalRemaining(i.guildId,i.user.id)) return i.reply({content:'⚠️ 你目前無法前往靶場。',ephemeral:true});
    const weapon=targetShootingSelectedWeapon(session);
    if(weapon.owned&&assetQuantity(i.guildId,i.user.id,weapon.weaponId)<1) return i.reply({content:'⚠️ 這把槍已不在你的武器庫，請重新選擇。',ephemeral:true});
    const cost=staminaCost(i.guildId,i.user.id,TARGET_SHOOTING_STAMINA_COST);
    if(stamina(i.guildId,i.user.id)<cost) return i.reply({content:`⚠️ 體力不足，需要 ${cost} 點。`,ephemeral:true});
    consumeStamina(i.guildId,i.user.id,cost);
    db.prepare('INSERT INTO target_shooting_records(guild_id,user_id,last_played_at) VALUES(?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET last_played_at=excluded.last_played_at').run(i.guildId,i.user.id,Date.now());
    session.started=true;
    session.targets=targetShootingTargets();
    return i.update({embeds:[targetShootingAimEmbed(session,`✅ 已進入靶位並消耗 ${cost} 體力，請選擇第一個目標。`)],components:targetShootingAimRows(session)});
  }
  if(i.isButton()&&i.customId.startsWith('target_shooting_aim:')&&i.guildId) {
    const [,token,roundText,indexText]=i.customId.split(':'),session=targetShootingSessions.get(token),targetRound=Number(roundText),targetIndex=Number(indexText);
    if(!session||session.guildId!==i.guildId||session.resolved||!session.started) return i.reply({content:'⚠️ 這次靶場訓練已經失效，請重新使用 `/玩法`。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟靶場訓練的玩家可以射擊。',ephemeral:true});
    if(!Number.isInteger(targetRound)||targetRound!==session.round) return i.reply({content:'⚠️ 這個目標已經移動，請使用目前畫面選擇。',ephemeral:true});
    const target=session.targets[targetIndex];
    if(!target||!Number.isInteger(targetIndex)) return i.reply({content:'⚠️ 找不到這個目標，請重新選擇。',ephemeral:true});
    const weapon=targetShootingSelectedWeapon(session),effectiveAccuracy=Math.min(95,Math.max(1,targetShootingAccuracy(weapon)+target.accuracyBonus));
    const result=targetShootingResult(effectiveAccuracy,Math.random,target.rewardMultiplier);
    session.round+=1;
    session.totalReward+=result.reward;
    session.totalScore+=result.score;
    session.shots.push({target,result,effectiveAccuracy});
    if(session.round<3) {
      session.targets=targetShootingTargets();
      return i.update({embeds:[targetShootingAimEmbed(session,`${result.hit?'🎯 命中':'💨 脫靶'}｜${target.name}｜${result.ring} ${result.score} 環${result.reward?`｜+${fmt(result.reward)} 金幣`:''}\n請選擇下一發目標。`)],components:targetShootingAimRows(session)});
    }
    session.resolved=true;
    if(session.totalReward>0) {
      changeBalance(i.guildId,i.user.id,session.totalReward,'payout',i.user.id,'打靶');
      recordCasinoGameWin(i.guildId,i.user.id,'打靶');
    }
    targetShootingSessions.delete(token);
    const shots=session.shots.map((shot,index)=>`第 ${index+1} 發：${shot.target.emoji} ${shot.target.name}｜${shot.result.ring} ${shot.result.score} 環｜${fmt(shot.result.reward)} 金幣`).join('\n');
    return i.update({embeds:[new EmbedBuilder().setColor(session.totalReward?0x35C46A:0x95A5A6).setTitle(session.totalReward?'🏁 打靶三發結算':'💨 打靶三發結算｜未命中').setDescription(
      `使用槍枝：**${weapon.name}**${weapon.owned?'':'（靶場提供）'}\n\n${shots}\n\n總環數：**${session.totalScore}**\n${session.totalReward?`總獎勵：**${fmt(session.totalReward)} 金幣**`:'本次未獲得獎勵。'}\n\n下次靶場訓練可於 <t:${Math.floor((Date.now()+TARGET_SHOOTING_COOLDOWN_MS)/1000)}:R> 再進行。`
    )],components:[]});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('casino_hub_action:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 這是其他玩家的私人快速面板，請使用 `/玩法` 開啟自己的面板。',ephemeral:true});
    const g=i.guildId,action=i.values[0],render=(embed,extraComponents=[])=>i.update(casinoHubPayload(g,ownerId,{embed,selected:action,extraComponents}));
    if(action==='home') return i.update(casinoHubPayload(g,ownerId));
    if(action==='wallet') return render(casinoHubWalletEmbed(g,ownerId));
    if(action==='profile') return render(casinoHubProfileEmbed(g,ownerId));
    if(action==='daily_claim') {
      const key=`${g}:${ownerId}`,now=Date.now(),last=daily.get(key)||0,wait=86400000-(now-last);
      if(wait>0) throw new Error(`距離下次領取還有 ${Math.ceil(wait/3600000)} 小時`);
      const reward=taipeiWeekday()===0?1000:500,before=balance(g,ownerId);
      daily.set(key,now);
      const next=changeBalance(g,ownerId,reward,'daily',ownerId,'每日獎勵');
      return render(casinoHubOverviewEmbed(g,ownerId,`🎁 已領取 **${fmt(next-before)}** 每日獎勵${reward===1000?'（週日雙倍）':''}。`));
    }
    if(action==='stamina_restore') {
      const result=claimDailyStaminaRestore(g,ownerId);
      return render(casinoHubOverviewEmbed(g,ownerId,`⚡ 已免費恢復 **${result.restored}** 體力，目前 **${result.stamina}/${result.max}**。`));
    }
    if(action==='supplies') return render(casinoHubSupplyEmbed(g,ownerId));
    if(action==='inventory') return render(casinoHubInventoryEmbed(g,ownerId));
    if(action==='pet_shop') return render(petShopOverviewEmbed(),petShopSelectRows(ownerId));
    if(action==='pets') {
      const payload=petProfilePayload(g,ownerId);
      return i.update({...payload,components:[casinoHubActionRow(ownerId,action),...petProfileComponents(g,ownerId),casinoHubFooterRow(ownerId)]});
    }
    if(action==='asset_shop') {
      const payload=assetShopLandingPayload(g,ownerId);
      return render(payload.embeds[0],payload.components);
    }
    if(action==='assets') return render(casinoHubAssetsEmbed(g,ownerId));
    if(action==='garage') return render(casinoHubGarageEmbed(g,ownerId));
    if(action==='transport') {
      await i.update(casinoHubPayload(g,ownerId,{embed:transportHubEmbed(g,ownerId),selected:action,extraComponents:transportHubComponents(g,ownerId)}));
      scheduleTransportPanelDeletion(i.message);
      return;
    }
    if(action==='career') return render(careerHomeEmbed(g,ownerId),careerHomeComponents(g,ownerId));
    if(action==='games') return render(miniGameLauncherEmbed(),[miniGameFeaturedRow(ownerId),miniGameMenuRow(ownerId)]);
    if(action==='heist') return render(heistCampaignEmbed(g,ownerId));
    return i.update(casinoHubPayload(g,ownerId));
  }
  if(i.isButton()&&i.customId.startsWith('casino_hub_')&&i.guildId) {
    const [action,ownerId]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 這是其他玩家的私人快速面板，請使用 `/玩法` 開啟自己的面板。',ephemeral:true});
    if(action==='casino_hub_help') return i.update({embeds:[commandHelpOverviewEmbed('casino')],components:commandHelpComponents('casino'),attachments:[]});
    return i.update(casinoHubPayload(i.guildId,ownerId));
  }
  if(i.isStringSelectMenu() && i.customId==='game_help_category') {
    const categoryKey=i.values[0] in commandHelpCategories?i.values[0]:'casino';
    return i.update({embeds:[commandHelpOverviewEmbed(categoryKey)],components:commandHelpComponents(categoryKey),attachments:[]});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('game_help_command:')) {
    const categoryKey=i.customId.split(':')[1] in commandHelpCategories?i.customId.split(':')[1]:'casino';
    const commandName=i.values[0];
    return i.update({embeds:[commandHelpCommandEmbed(commandName)],components:commandHelpComponents(categoryKey,commandName),attachments:[]});
  }
  // Keep previously posted /玩法 messages working after the menu upgrade.
  if(i.isStringSelectMenu() && i.customId==='game_help_select') {
    return i.update({embeds:[commandHelpOverviewEmbed('casino')],components:commandHelpComponents('casino'),attachments:[]});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('property_business_select:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1],propertyId=i.values[0];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有房地產擁有者可以管理這棟建築。',ephemeral:true});
    if(!ownedPropertyBusinessAssets(i.guildId,ownerId).some(row=>row.asset_id===propertyId)) return i.reply({content:'⚠️ 這棟建築已不在你的資產中。',ephemeral:true});
    return i.update(propertyBusinessPayload(i.guildId,ownerId,propertyId));
  }
  if(i.isButton()&&i.customId.startsWith('property_')&&i.guildId) {
    const [action,ownerId,propertyId]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有房地產擁有者可以操作。',ephemeral:true});
    try {
      // 房地產升級會同時寫入帳本、更新資料庫並重新上傳建築圖片；先確認互動，避免行動網路下超過 Discord 的 3 秒回應期限。
      await i.deferUpdate();
      if(action==='property_register') {
        registerPropertyBusiness(i.guildId,ownerId,propertyId);
        return i.editReply(propertyBusinessPayload(i.guildId,ownerId,propertyId,'✅ 公司登記完成，現在可開始招商。'));
      }
      if(action==='property_start') {
        const result=startPropertyOperation(i.guildId,ownerId,propertyId),upkeep=result.upkeep.charges.length?`\n今日／本週費用：${result.upkeep.charges.map(charge=>`${charge.label} ${fmt(charge.amount)}`).join('｜')}`:'';
        return i.editReply(propertyBusinessPayload(i.guildId,ownerId,propertyId,`🏗️ 已啟動${result.asset.propertyBusiness.label}。\n市場事件：${result.event.emoji} **${result.event.name}**｜${result.event.text}\n預計營收：**${fmt(result.grossRevenue)}**｜招商成本：**${fmt(result.baseCost)}**${upkeep}`));
      }
      if(action==='property_claim') {
        const result=claimPropertyRevenue(i.guildId,ownerId,propertyId);
        return i.editReply(propertyBusinessPayload(i.guildId,ownerId,propertyId,`💰 已領取 **${fmt(result.operation.gross_revenue)}** 租金收入，本期淨收益 **${fmt(result.profit)}**。`));
      }
      if(action==='property_upgrade') {
        const result=upgradePropertyBusiness(i.guildId,ownerId,propertyId);
        return i.editReply(propertyBusinessPayload(i.guildId,ownerId,propertyId,`⬆️ 建築已升至 **Lv.${result.business.level}**，支付 **${fmt(result.cost)}**；下一期租金提高 8%。`));
      }
      if(action==='property_refresh') return i.editReply(propertyBusinessPayload(i.guildId,ownerId,propertyId));
      return i.editReply(propertyBusinessPayload(i.guildId,ownerId,propertyId));
    } catch(error) {
      console.error(`房地產互動失敗 action=${action} guild=${i.guildId} user=${ownerId}: ${error.message}`);
      return i.followUp({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('hideout_property:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1],propertyId=i.values[0],property=assetCatalog[propertyId];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有藏身處主人可以變更據點。',ephemeral:true});
    if(!property||property.category!=='房地產'||property.temporaryHours||assetQuantity(i.guildId,ownerId,propertyId)<1) {
      return i.reply({content:'⚠️ 這項房地產無法設為藏身處，或已不在你的資產中。',ephemeral:true});
    }
    db.prepare(`INSERT INTO player_hideouts(guild_id,user_id,property_id) VALUES(?,?,?)
      ON CONFLICT(guild_id,user_id) DO UPDATE SET property_id=excluded.property_id,updated_at=CURRENT_TIMESTAMP`).run(i.guildId,ownerId,propertyId);
    return i.update({embeds:[hideoutEmbed(i.guildId,ownerId,`✅ 已將 **${property.name}** 設為目前藏身處；既有升級全部保留。`)],components:hideoutComponents(i.guildId,ownerId)});
  }
  if(i.isButton()&&i.customId.startsWith('hideout_upgrade:')&&i.guildId) {
    const [,ownerId,key]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有藏身處主人可以購買升級。',ephemeral:true});
    try {
      const result=purchaseHideoutUpgrade(i.guildId,ownerId,key);
      return i.update({embeds:[hideoutEmbed(i.guildId,ownerId,`✅ ${result.definition.emoji} **${result.definition.name}** 已升至 **Lv.${result.level}**，支付 ${fmt(result.cost)} 金幣。`)],components:hideoutComponents(i.guildId,ownerId)});
    } catch(error) {
      return i.reply({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('hideout_showcase_category:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1],categoryKey=i.values[0];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有藏身處主人可以操作資產展示。',ephemeral:true});
    if(!hideoutRecord(i.guildId,ownerId)) return i.reply({content:'⚠️ 請先設定一間有效的藏身處。',ephemeral:true});
    if(!hideoutShowcaseCategories[categoryKey]) return i.reply({content:'⚠️ 找不到這個展示分類。',ephemeral:true});
    return i.update({
      embeds:[hideoutEmbed(i.guildId,ownerId),hideoutShowcaseEmbed(i.guildId,ownerId,categoryKey)],
      components:hideoutComponents(i.guildId,ownerId,{showcaseCategory:categoryKey}),
      attachments:[]
    });
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('hideout_showcase_asset:')&&i.guildId) {
    const [,ownerId,categoryKey]=i.customId.split(':'),assetId=i.values[0];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有藏身處主人可以操作資產展示。',ephemeral:true});
    if(!hideoutRecord(i.guildId,ownerId)) return i.reply({content:'⚠️ 請先設定一間有效的藏身處。',ephemeral:true});
    const row=hideoutShowcaseAssets(i.guildId,ownerId,categoryKey).find(entry=>entry.asset_id===assetId);
    const asset=row&&assetCatalog[assetId],detail=asset&&hideoutShowcaseEmbed(i.guildId,ownerId,categoryKey,assetId);
    if(!asset||!detail) return i.reply({content:'⚠️ 這項資產已不在你的收藏中。',ephemeral:true});
    const payload={
      embeds:[hideoutEmbed(i.guildId,ownerId),detail],
      components:hideoutComponents(i.guildId,ownerId,{showcaseCategory:categoryKey,showcaseAssetId:assetId}),
      attachments:[]
    };
    const image=assetDisplayImage(asset,assetId),path=image&&assetPath(image);
    if(path&&existsSync(path)) {
      const imageName=`hideout_${assetId}${extname(image)||'.png'}`;
      detail.setImage(`attachment://${imageName}`);
      payload.files=[new AttachmentBuilder(path,{name:imageName})];
    }
    return i.update(payload);
  }
  if(i.isButton()&&i.customId.startsWith('hideout_raid_return:')&&i.guildId) {
    const token=i.customId.split(':')[1],raid=activeHideoutRaids.get(token);
    if(!raid||raid.resolved||raid.guildId!==i.guildId) return i.reply({content:'⚠️ 這次警察攻堅已經結束。',ephemeral:true});
    if(i.user.id!==raid.userId) return i.reply({content:'⚠️ 只有遭到攻堅的藏身處主人可以反擊。',ephemeral:true});
    raid.returned=true;
    const weapons=ownedHideoutRaidWeapons(raid.guildId,raid.userId);
    const notice=weapons.length?'你已趕回藏身處，立刻從武器庫選擇武器！':'你已趕回藏身處，但目前沒有同時備有彈藥的武器，只能棄守撤離。';
    return i.update({content:`🚨 <@${raid.userId}> 已返回藏身處。`,embeds:[hideoutRaidEmbed(raid,notice)],components:hideoutRaidRows(token,raid)});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('hideout_raid_weapon:')&&i.guildId) {
    const token=i.customId.split(':')[1],raid=activeHideoutRaids.get(token),weaponId=i.values[0];
    if(!raid||raid.resolved||raid.guildId!==i.guildId) return i.reply({content:'⚠️ 這次警察攻堅已經結束。',ephemeral:true});
    if(i.user.id!==raid.userId) return i.reply({content:'⚠️ 只有藏身處主人可以選擇反擊武器。',ephemeral:true});
    if(!ownedHideoutRaidWeapons(raid.guildId,raid.userId).some(entry=>entry.weaponId===weaponId)) return i.reply({content:'⚠️ 你沒有這把武器，或對應彈藥已用完。',ephemeral:true});
    raid.weaponId=weaponId;
    return i.update({embeds:[hideoutRaidEmbed(raid,'武器已就緒，按下「反擊警察」開始交火。')],components:hideoutRaidRows(token,raid)});
  }
  if(i.isButton()&&i.customId.startsWith('hideout_raid_fight:')&&i.guildId) {
    const token=i.customId.split(':')[1],raid=activeHideoutRaids.get(token);
    if(!raid||raid.resolved||raid.guildId!==i.guildId) return i.reply({content:'⚠️ 這次警察攻堅已經結束。',ephemeral:true});
    if(i.user.id!==raid.userId) return i.reply({content:'⚠️ 只有藏身處主人可以反擊。',ephemeral:true});
    const selected=ownedHideoutRaidWeapons(raid.guildId,raid.userId).find(entry=>entry.weaponId===raid.weaponId);
    if(!raid.returned||!selected) return i.reply({content:'⚠️ 請先返回藏身處並選擇持有且備有彈藥的武器。',ephemeral:true});
    const remaining=assetQuantity(raid.guildId,raid.userId,selected.weapon.ammoId)-1;
    setAssetQuantity(raid.guildId,raid.userId,selected.weapon.ammoId,remaining);
    db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
      .run(raid.guildId,raid.userId,0,balance(raid.guildId,raid.userId),'hideout_raid_ammo',raid.userId,`${selected.weapon.name} 反擊警察消耗 ${assetCatalog[selected.weapon.ammoId].name} x1｜剩餘 ${remaining}`);
    const successChance=Math.min(95,45+selected.weapon.robber*5+raid.securityLevel*5),success=Math.random()*100<successChance;
    raid.resolved=true;
    activeHideoutRaids.delete(token);
    if(success) {
      return i.update({content:`✅ <@${raid.userId}> 成功守住藏身處！`,embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('🔫 藏身處反擊成功').setDescription(
        `<@${raid.userId}> 使用 **${selected.weapon.name}** 擊退攻堅警察！\n\n反擊成功率：**${successChance}%**\n保全系統：**Lv.${raid.securityLevel}**\n彈藥消耗：**${assetCatalog[selected.weapon.ammoId].name} ×1**\n\n藏身處、房產與所有展示資產均安全無損。`
      )],components:[]});
    }
    const result=applyHideoutRaidLoss(raid,`使用 ${selected.weapon.name} 反擊失敗。`);
    return i.update({content:`🚔 <@${raid.userId}> 反擊失敗。`,embeds:[hideoutRaidLossEmbed(raid,result,`使用 **${selected.weapon.name}** 交火後遭到警方壓制。反擊成功率為 **${successChance}%**。`)],components:[]});
  }
  if(i.isButton()&&i.customId.startsWith('hideout_raid_abandon:')&&i.guildId) {
    const token=i.customId.split(':')[1],raid=activeHideoutRaids.get(token);
    if(!raid||raid.resolved||raid.guildId!==i.guildId) return i.reply({content:'⚠️ 這次警察攻堅已經結束。',ephemeral:true});
    if(i.user.id!==raid.userId) return i.reply({content:'⚠️ 只有藏身處主人可以做出決定。',ephemeral:true});
    raid.resolved=true;
    activeHideoutRaids.delete(token);
    const result=applyHideoutRaidLoss(raid,'選擇棄守藏身處，警方在撤離途中逮捕玩家。');
    return i.update({content:`🚔 <@${raid.userId}> 選擇棄守藏身處。`,embeds:[hideoutRaidLossEmbed(raid,result,'選擇棄守藏身處，警方在撤離途中逮捕玩家。')],components:[]});
  }
  if(i.isButton()&&i.customId.startsWith('vehicle_mod_open:')&&i.guildId) {
    const [,ownerId,assetId]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有車主可以改裝這輛車。',ephemeral:true});
    const asset=assetCatalog[assetId],owned=assetQuantity(i.guildId,ownerId,assetId);
    if(!owned||!asset||!modifiableVehicleCategories.has(asset.category)) return i.reply({content:'⚠️ 這輛車已不在你的車庫，或不支援改裝。',ephemeral:true});
    const token=Math.random().toString(36).slice(2,10),session={guildId:i.guildId,userId:ownerId,assetId,category:null,pending:null};
    vehicleModSessions.set(token,session); setTimeout(()=>vehicleModSessions.delete(token),10*60*1000);
    await i.deferUpdate();
    const payload=includeVehicleModTutorial(await vehicleModPayload(i.guildId,ownerId,assetId),i.guildId,ownerId);
    return i.editReply({...payload,components:vehicleModComponents(token,session),attachments:[]});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('vehicle_mod_vehicle:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=vehicleModSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次改裝工作階段已失效，請重新使用 `/改裝`。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟改裝的車主可以操作。',ephemeral:true});
    const assetId=i.values[0],asset=assetCatalog[assetId];
    const owned=assetsOf(i.guildId,session.userId).some(row=>row.asset_id===assetId);
    if(!owned||!asset||!modifiableVehicleCategories.has(asset.category)||!vehicleHasVisualMods(assetId)) return i.reply({content:'⚠️ 這輛車不在你的車庫，或尚未完成圖片改裝素材。',ephemeral:true});
    session.assetId=assetId;
    session.category=null;
    session.pending=null;
    await i.deferUpdate();
    return i.editReply({...await vehicleModPayload(i.guildId,session.userId,assetId),components:vehicleModComponents(token,session),attachments:[]});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('vehicle_mod_category:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=vehicleModSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次改裝工作階段已失效，請重新使用 `/改裝`。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟改裝的車主可以操作。',ephemeral:true});
    const category=i.values[0];
    if(!vehicleModCatalog[category]) return i.reply({content:'⚠️ 找不到這個改裝分類。',ephemeral:true});
    session.category=category;
    session.pending=null;
    await i.deferUpdate();
    return i.editReply({...await vehicleModPayload(i.guildId,session.userId,session.assetId),components:vehicleModComponents(token,session),attachments:[]});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('vehicle_mod_option:')&&i.guildId) {
    const [,token,category]=i.customId.split(':'),session=vehicleModSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次改裝工作階段已失效，請重新使用 `/改裝`。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟改裝的車主可以操作。',ephemeral:true});
    if(category!==session.category) return i.reply({content:'⚠️ 改裝分類已變更，請重新選擇零件。',ephemeral:true});
    const optionId=i.values[0],definition=vehicleModCatalog[category],option=vehicleModOption(category,optionId);
    if(!definition||!option) return i.reply({content:'⚠️ 找不到這個改裝零件。',ephemeral:true});
    const currentId=vehicleMods(i.guildId,session.userId,session.assetId)[definition.column];
    if(currentId===optionId) return i.reply({content:'⚠️ 這項改裝目前已經裝備中。',ephemeral:true});
    const previewSelections=vehicleModSelections(i.guildId,session.userId,session.assetId,{category,optionId});
    if(vehicleExteriorModCategories.has(category)&&!vehicleVisualConfigSupported(session.assetId,previewSelections)) return i.reply({content:'⚠️ 這個外觀組合尚未完成圖片素材，無法產生預覽。',ephemeral:true});
    const price=vehicleModCost(i.guildId,session.userId,session.assetId,category,optionId);
    session.pending={category,optionId,price};
    await i.deferUpdate();
    const notice=`👁️ 預覽：**${vehicleModOptionName(session.assetId,category,optionId)}**｜確認價格 **${fmt(price)}**。\n目前尚未扣款、尚未保存；滿意後請按「確認預覽並安裝」。`;
    return i.editReply({...await vehicleModPayload(i.guildId,session.userId,session.assetId,notice,session.pending),components:vehicleModComponents(token,session),attachments:[]});
  }
  if(i.isButton()&&i.customId.startsWith('vehicle_mod_confirm:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=vehicleModSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次改裝工作階段已失效，請重新使用 `/改裝`。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟改裝的車主可以操作。',ephemeral:true});
    if(!session.pending) return i.reply({content:'⚠️ 目前沒有待確認的改裝。',ephemeral:true});
    const {category,optionId}=session.pending;
    let result;
    try { result=purchaseVehicleMod(i.guildId,session.userId,session.assetId,category,optionId); }
    catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
    session.pending=null;
    await i.deferUpdate();
    const notice=`✅ 已安裝 **${vehicleModOptionName(session.assetId,category,optionId)}**，支付 **${fmt(result.price)}**。`;
    return i.editReply({...await vehicleModPayload(i.guildId,session.userId,session.assetId,notice),components:vehicleModComponents(token,session),attachments:[]});
  }
  if(i.isButton()&&i.customId.startsWith('vehicle_mod_cancel:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=vehicleModSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次改裝工作階段已失效，請重新使用 `/改裝`。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有開啟改裝的車主可以操作。',ephemeral:true});
    if(!session.pending) return i.reply({content:'⚠️ 目前沒有待取消的改裝。',ephemeral:true});
    const option=vehicleModOption(session.pending.category,session.pending.optionId);
    session.pending=null;
    await i.deferUpdate();
    const notice=`↩️ 已取消 **${option?.name||'這項改裝'}**，沒有扣除金幣。`;
    return i.editReply({...await vehicleModPayload(i.guildId,session.userId,session.assetId,notice),components:vehicleModComponents(token,session),attachments:[]});
  }
  if(i.isButton()&&i.customId.startsWith('vehicle_mod_done:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=vehicleModSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次改裝工作階段已失效。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有車主可以完成改裝。',ephemeral:true});
    if(session.pending) return i.reply({content:'⚠️ 請先確認或取消待安裝零件。',ephemeral:true});
    vehicleModSessions.delete(token);
    return i.update({components:[]});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('car_blindbox_catalog:')) {
    const packId=i.customId.split(':')[1]||'standard',pack=blindBoxPacks[packId],assetId=i.values[0],asset=assetCatalog[assetId];
    if(!pack||!pack.ids.includes(assetId)||!asset) return i.reply({content:'⚠️ 找不到這輛汽車盲盒車款。',ephemeral:true});
    const hidden=blindBoxPackHiddenIds(packId).includes(assetId),chance=blindBoxChanceLabel(assetId,packId);
    const embed=new EmbedBuilder().setColor(hidden?0xFFD700:pack.color).setTitle(asset.name).setDescription(`所屬盲盒：**${pack.name}**\n稀有度：**${asset.rarity}**\n取得機率：**${chance}**\n參考價值：**${fmt(asset.price)}**\n資產增益：**${assetBuffLabel(assetId,asset.buff)}**\n${assetBuffDescription(assetId,asset.buff)}\n\n${asset.description}`);
    return i.update({...assetMediaPayload(embed,assetId,asset),components:[carBlindBoxCatalogRow(packId,assetId)],attachments:[]});
  }
  if(i.isButton()&&i.customId.startsWith('asset_auction_bid:')&&i.guildId) {
    const [,ownerId,auctionIdText]=i.customId.split(':'),auction=assetAuctionById(Number(auctionIdText));
    if(!auction||auction.status!=='active'||auction.ends_at<=Date.now()) return i.reply({content:'⚠️ 這場拍賣已結束，請按重新整理。',ephemeral:true});
    return i.showModal(assetAuctionBidModal(auction));
  }
  if(i.isButton()&&i.customId.startsWith('asset_auction_public_bid:')&&i.guildId) {
    const auction=assetAuctionById(Number(i.customId.split(':')[1]));
    if(!auction||auction.status!=='active'||auction.ends_at<=Date.now()) return i.reply({content:'⚠️ 這場拍賣已結束，請按重新整理。',ephemeral:true});
    return i.showModal(assetAuctionBidModal(auction));
  }
  if(i.isModalSubmit()&&i.customId.startsWith('asset_auction_bid_modal:')&&i.guildId) {
    const fields=i.customId.split(':'),auctionIdText=fields.length===2?fields[1]:fields[2];
    const amount=Number(i.fields.getTextInputValue('amount').replace(/[,\s]/g,''));
    try {
      await i.deferReply({ephemeral:true});
      const result=placeAssetAuctionBid(i.guildId,i.user.id,Number(auctionIdText),amount);
      const notice=`💰 **出價成功！**\n本次最高出價：**${fmt(result.amount)}**｜新增託管：**${fmt(result.escrowNeeded)}**${result.extended?'\n⏱️ 因最後 5 分鐘出價，結束時間已延長 5 分鐘。':''}`;
      await i.editReply({content:notice});
      return;
    } catch(error) {
      return i.editReply({content:`⚠️ 出價失敗：${error.message}`});
    }
  }
  if(i.isButton()&&i.customId.startsWith('asset_auction_refresh:')&&i.guildId) {
    const [,ownerId,token]=i.customId.split(':'),session=assetShopSessions.get(token);
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 請使用自己的資產拍賣面板。',ephemeral:true});
    if(!session||session.guildId!==i.guildId||session.userId!==ownerId) return i.reply({content:'⚠️ 這個拍賣面板已失效，請重新使用 `/資產商城`。',ephemeral:true});
    return i.update({...assetAuctionPayload(i.guildId,ownerId,token),attachments:[]});
  }
  if(i.isButton()&&i.customId.startsWith('asset_auction_shop:')&&i.guildId) {
    const [,ownerId,token]=i.customId.split(':'),session=assetShopSessions.get(token);
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 請使用自己的資產拍賣面板。',ephemeral:true});
    if(!session||session.guildId!==i.guildId||session.userId!==ownerId) return i.reply({content:'⚠️ 這個拍賣面板已失效，請重新使用 `/資產商城`。',ephemeral:true});
    Object.assign(session,{categoryKey:null,sectionKey:null,page:0,assetId:null});
    return i.update({embeds:[assetShopOverviewEmbed()],components:assetShopLandingComponents(token),attachments:[],files:[]});
  }
  if(i.isButton() && (i.customId.startsWith('asset_shop_inventory:')||i.customId.startsWith('asset_shop_refresh:')) && i.guildId) {
    const [action,token]=i.customId.split(':'),session=assetShopSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次資產商城瀏覽已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(session.userId!==i.user.id) return i.reply({content:'⚠️ 只有開啟商城的玩家可以操作這組按鈕。',ephemeral:true});
    if(action==='asset_shop_inventory') return i.reply({embeds:[casinoHubAssetsEmbed(i.guildId,i.user.id)],ephemeral:true});
    Object.assign(session,{categoryKey:null,sectionKey:null,page:0,assetId:null});
    return i.update({embeds:[assetShopOverviewEmbed()],components:assetShopLandingComponents(token),attachments:[],files:[]});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('asset_shop_category:') && i.guildId) {
    const token=i.customId.split(':')[1],session=assetShopSessions.get(token),categoryKey=i.values[0];
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次資產商城瀏覽已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(session.userId!==i.user.id) return i.reply({content:'⚠️ 只有開啟商城的玩家可以操作這組選單。',ephemeral:true});
    if(categoryKey!=='auction'&&!assetShopCategories[categoryKey]) return i.reply({content:'⚠️ 找不到這個資產分類。',ephemeral:true});
    session.categoryKey=categoryKey;
    session.sectionKey=null;
    session.page=0;
    session.assetId=null;
    if(categoryKey==='auction') return i.update({...assetAuctionPayload(i.guildId,i.user.id,token),attachments:[]});
    return i.update({embeds:[assetShopOverviewEmbed(categoryKey,0)],components:assetShopComponents(token,categoryKey,0),attachments:[]});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('asset_shop_armory_section:') && i.guildId) {
    const token=i.customId.split(':')[1],session=assetShopSessions.get(token),sectionKey=i.values[0];
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次資產商城瀏覽已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(session.userId!==i.user.id) return i.reply({content:'⚠️ 只有開啟商城的玩家可以操作這組選單。',ephemeral:true});
    if(session.categoryKey!=='armory'||!armoryShopSections[sectionKey]) return i.reply({content:'⚠️ 找不到這個武器商城分類。',ephemeral:true});
    session.sectionKey=sectionKey;
    session.page=0;
    session.assetId=null;
    return i.update({embeds:[assetShopOverviewEmbed('armory',0,sectionKey)],components:assetShopComponents(token,'armory',0,null,null,sectionKey),attachments:[]});
  }
  if(i.isButton() && i.customId.startsWith('asset_shop_page:') && i.guildId) {
    const [,token,categoryKey,pageText]=i.customId.split(':'),session=assetShopSessions.get(token);
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次資產商城瀏覽已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(session.userId!==i.user.id) return i.reply({content:'⚠️ 只有開啟商城的玩家可以操作這組按鈕。',ephemeral:true});
    if(!assetShopCategories[categoryKey]) return i.reply({content:'⚠️ 找不到這個資產分類。',ephemeral:true});
    const sectionKey=categoryKey==='armory'?session.sectionKey:null;
    const info=assetShopPageInfo(categoryKey,Number(pageText),sectionKey);
    session.categoryKey=categoryKey;
    session.page=info.page;
    session.assetId=null;
    return i.update({embeds:[assetShopOverviewEmbed(categoryKey,info.page,sectionKey)],components:assetShopComponents(token,categoryKey,info.page,null,null,sectionKey),attachments:[]});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('asset_shop_product:') && i.guildId) {
    const [,token,pageText]=i.customId.split(':'),session=assetShopSessions.get(token),assetId=i.values[0],asset=assetCatalog[assetId];
    if(!session||session.guildId!==i.guildId) return i.reply({content:'⚠️ 這次資產商城瀏覽已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(session.userId!==i.user.id) return i.reply({content:'⚠️ 只有開啟商城的玩家可以選擇商品。',ephemeral:true});
    const categoryKey=session.categoryKey,sectionKey=categoryKey==='armory'?session.sectionKey:null,page=assetShopPageInfo(session.categoryKey,Number(pageText),sectionKey).page;
    if(!asset||!assetIsForSale(asset)||!assetShopEntries(categoryKey,sectionKey).some(([id])=>id===assetId)) return i.reply({content:'⚠️ 這項資產目前無法在此分類購買，可能已經結束限時販售。',ephemeral:true});
    session.page=page;
    session.assetId=assetId;
    const purchaseToken=Math.random().toString(36).slice(2,10);
    if(assetId==='daily_rental_suite') {
      assetPurchaseOffers.set(purchaseToken,{guildId:i.guildId,userId:i.user.id,rootAssetId:assetId,assetId,quantity:1,variantId:null,processing:false});
      setTimeout(()=>assetPurchaseOffers.delete(purchaseToken),5*60*1000);
      const options=Object.values(rentalSuiteVariants).map(variant=>`• **${variant.name}**｜${variant.description}`).join('\n');
      const embed=new EmbedBuilder().setColor(0x5865F2).setTitle('🔑 選擇 24 小時日租套房').setDescription(`${options}\n\n請使用房型下拉選單選擇；房型圖片會立即顯示，確認後才會扣款。`);
      return i.update({...assetMediaPayload(embed,assetId,asset),components:[assetShopCategoryRow(token,categoryKey),rentalSuiteSelectRow(purchaseToken)],attachments:[]});
    }
    assetPurchaseOffers.set(purchaseToken,{guildId:i.guildId,userId:i.user.id,assetId,quantity:1,ammoBoxes:asset.category==='武器'?1:0,shopToken:token,categoryKey,sectionKey,page,processing:false});
    setTimeout(()=>assetPurchaseOffers.delete(purchaseToken),5*60*1000);
    const embed=assetPurchasePreviewEmbed(i.guildId,i.user.id,assetId,categoryKey,1);
    return i.update({...assetMediaPayload(embed,assetId,asset),components:assetShopComponents(token,categoryKey,page,assetId,purchaseToken,sectionKey),attachments:[]});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('asset_purchase_ammo:') && i.guildId) {
    const purchaseToken=i.customId.split(':')[1],offer=assetPurchaseOffers.get(purchaseToken);
    if(!offer||offer.guildId!==i.guildId) return i.reply({content:'⚠️ 這次資產購買確認已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(i.user.id!==offer.userId) return i.reply({content:'⚠️ 只有發起購買的玩家可以選擇彈藥數量。',ephemeral:true});
    const asset=assetCatalog[offer.assetId],ammoBoxes=Number(i.values[0]);
    if(asset?.category!=='武器'||![1,5,10,20,50].includes(ammoBoxes)) return i.reply({content:'⚠️ 無效的彈藥箱數量。',ephemeral:true});
    offer.ammoBoxes=ammoBoxes;
    const embed=assetPurchasePreviewEmbed(i.guildId,i.user.id,offer.assetId,offer.categoryKey,ammoBoxes);
    const existingImage=i.message.embeds[0]?.data?.image?.url;
    if(existingImage) embed.setImage(existingImage);
    return i.update({embeds:[embed],components:assetShopComponents(offer.shopToken,offer.categoryKey,offer.page,offer.assetId,purchaseToken,offer.sectionKey)});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('asset_purchase_quantity:') && i.guildId) {
    const purchaseToken=i.customId.split(':')[1],offer=assetPurchaseOffers.get(purchaseToken);
    if(!offer||offer.guildId!==i.guildId) return i.reply({content:'⚠️ 這次資產購買確認已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(i.user.id!==offer.userId) return i.reply({content:'⚠️ 只有發起購買的玩家可以選擇購買數量。',ephemeral:true});
    const asset=assetCatalog[offer.assetId],quantity=Number(i.values[0]);
    if(asset?.category!=='彈藥'||![1,5,10,20,50].includes(quantity)) return i.reply({content:'⚠️ 無效的彈藥箱數量。',ephemeral:true});
    offer.quantity=quantity;
    const embed=assetPurchasePreviewEmbed(i.guildId,i.user.id,offer.assetId,offer.categoryKey,1,quantity);
    const existingImage=i.message.embeds[0]?.data?.image?.url;
    if(existingImage) embed.setImage(existingImage);
    return i.update({embeds:[embed],components:assetShopComponents(offer.shopToken,offer.categoryKey,offer.page,offer.assetId,purchaseToken,offer.sectionKey)});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('rental_suite_select:') && i.guildId) {
    const token=i.customId.split(':')[1],offer=assetPurchaseOffers.get(token);
    if(!offer||offer.guildId!==i.guildId||offer.rootAssetId!=='daily_rental_suite') return i.reply({content:'⚠️ 這次日租套房選擇已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(i.user.id!==offer.userId) return i.reply({content:'⚠️ 只有發起租用的玩家可以選擇房型。',ephemeral:true});
    const variantId=i.values[0],variant=rentalSuiteVariants[variantId];
    if(!variant) return i.reply({content:'⚠️ 找不到這個日租套房房型。',ephemeral:true});
    const asset=assetCatalog[variant.assetId];
    offer.assetId=variant.assetId;
    offer.variantId=variantId;
    const buffId=asset.buff,total=asset.price;
    const buffPreview=asset.randomRentalBuffs
      ? `**🎲 入住後隨機決定（租用期間）**\n可能獲得大量增益，也可能遭受嚴重減益；抽出的效果會固定 **${asset.temporaryHours} 小時**，期間無法免費重抽。`
      : `**${assetBuffLabel(variant.assetId,buffId)}（租用期間）**\n${assetBuffDescription(variant.assetId,buffId)}\n\n⏳ 租期：**${asset.temporaryHours} 小時**，到期自動失效。`;
    const row=new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`asset_purchase_confirm:${token}`).setLabel('確認租用').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`asset_purchase_cancel:${token}`).setLabel('取消').setEmoji('❌').setStyle(ButtonStyle.Danger)
    );
    const embed=new EmbedBuilder().setColor(0xF5B942).setTitle(`🔑 ${variant.name}｜租用確認`).setDescription(`${variant.description}\n\n分類：**${asset.category}**\n稀有度：**${asset.rarity}**\n租金：**${fmt(asset.price)}**\n總價：**${fmt(total)}**\n目前金庫：**${fmt(balance(i.guildId,i.user.id))}**\n\n🎲 資產增益\n${buffPreview}\n\n請先查看下方房型圖片，再決定是否租用。確認後才會扣款；本次確認於 **5 分鐘**後失效。`);
    const previewAsset={...asset,name:variant.name,images:undefined,image:variant.image};
    return i.update({...assetMediaPayload(embed,`${variant.assetId}_${variantId}`,previewAsset),components:[row],attachments:[]});
  }
  if(i.isButton() && i.customId.startsWith('asset_purchase_') && i.guildId) {
    const [action,token]=i.customId.split(':'),offer=assetPurchaseOffers.get(token);
    if(!offer||offer.guildId!==i.guildId) return i.reply({content:'⚠️ 這次資產購買確認已失效，請重新使用 `/資產商城`。',ephemeral:true});
    if(i.user.id!==offer.userId) return i.reply({content:'⚠️ 只有發起購買的玩家可以操作這組按鈕。',ephemeral:true});
    const asset=assetCatalog[offer.assetId],variant=offer.variantId?rentalSuiteVariants[offer.variantId]:null;
    const displayName=variant?`${asset.name}｜${variant.name}`:asset.name;
    if(action==='asset_purchase_cancel') {
      assetPurchaseOffers.delete(token);
      return i.update({embeds:[new EmbedBuilder().setColor(0x607D8B).setTitle('❌ 已取消資產購買').setDescription(`${displayName} × **${offer.quantity}**\n沒有扣除任何金幣，也沒有新增資產。`)],components:[],attachments:[]});
    }
    if(offer.processing) return i.reply({content:'⏳ 這筆購買正在處理中。',ephemeral:true});
    offer.processing=true;
    try {
      const result=buyAsset(i.guildId,i.user.id,offer.assetId,offer.quantity,offer.ammoBoxes||1),buff=assetBuffs[result.buffId];
      assetPurchaseOffers.delete(token);
      const includedAmmo=result.includedAmmoId?assetCatalog[result.includedAmmoId]:null;
      const includedAmmoText=includedAmmo
        ? `\n🎁 隨槍彈藥：**${includedAmmo.name} × ${result.includedAmmoQuantity}**\n首箱免費｜額外加購：**${result.extraAmmoQuantity} 箱（${fmt(result.ammoCost)}）**\n目前彈藥庫存：**${assetQuantity(i.guildId,i.user.id,result.includedAmmoId)}**`
        : '';
      const ownership=result.temporary
        ? `🎲 本次入住效果：**${assetBuffLabel(offer.assetId,result.buffId)}**\n${assetBuffDescription(offer.assetId,result.buffId)}\n\n⏳ 使用期限：<t:${Math.floor(result.expiresAt/1000)}:F>（<t:${Math.floor(result.expiresAt/1000)}:R>）\n此為 **24 小時租用**，到期後自動失效，不會成為永久房產。`
        : asset.combatItem
          ? `🔫 **${assetBuffs.combat.name}**\n${asset.category==='武器'?'武器已永久登記在你的軍械庫中，不會因行動而消失。':'彈藥已加入庫存，搶劫行動時會自動消耗對應彈藥箱。'}\n目前持有：**${assetQuantity(i.guildId,i.user.id,offer.assetId)}**${includedAmmoText}`
          : `🎲 永久增益：**${assetBuffLabel(offer.assetId,result.buffId)}**\n${assetBuffDescription(offer.assetId,result.buffId)}\n\n資產已登記在你的名下。`;
      const embed=new EmbedBuilder().setColor(0x35C46A).setTitle(result.temporary?'🔑 房產租用完成':'🔑 資產購買完成').setDescription(`${displayName} × **${offer.quantity}**\n分類：${asset.category}\n稀有度：${asset.rarity||'一般'}\n支付：**${fmt(result.total)}**\n金庫：${fmt(result.next)}\n\n${ownership}\n\n⏳ 此訊息將在 **1 分鐘後**自動刪除。`);
      await i.update({embeds:[embed],components:[],attachments:[],files:[]});
      setTimeout(()=>i.message.delete().catch(()=>{}),60*1000);
      return;
    } catch(error) {
      offer.processing=false;
      return i.reply({content:`⚠️ 購買失敗：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton() && i.customId.startsWith('vehicle_recycle_') && i.guildId) {
    const [action,token]=i.customId.split(':'),offer=vehicleRecycleOffers.get(token);
    if(!offer||offer.guildId!==i.guildId) return i.reply({content:'⚠️ 這次回收確認已失效，請重新使用 `/回收廠`。',ephemeral:true});
    if(i.user.id!==offer.userId) return i.reply({content:'⚠️ 只有發起回收的玩家可以操作。',ephemeral:true});
    const asset=assetCatalog[offer.assetId];
    if(action==='vehicle_recycle_cancel') {
      vehicleRecycleOffers.delete(token);
      return i.update({embeds:[new EmbedBuilder().setColor(0x607D8B).setTitle('♻️ 已取消載具回收').setDescription(`${asset.name} × **${offer.quantity}**\n載具與增益均未變動。`)],components:[],attachments:[],files:[]});
    }
    if(offer.processing) return i.reply({content:'⏳ 這輛載具正在回收處理中。',ephemeral:true});
    offer.processing=true;
    try {
      const result=recycleVehicleAsset(i.guildId,i.user.id,offer.assetId,offer.quantity);
      vehicleRecycleOffers.delete(token);
      const embed=new EmbedBuilder().setColor(0x35C46A).setTitle('🏭 載具已壓成廢鐵').setDescription(`回收載具：**${asset.name} × ${result.quantity}**\n返還比例：**原價 30%**\n獲得金幣：**${fmt(result.reward)}**\n剩餘數量：**${result.remaining}**\n金庫：**${fmt(result.next)}**\n\n若已回收最後一輛，同款載具的永久增益與改裝資料也已移除。`);
      await i.update({embeds:[embed],components:[],attachments:[],files:[]});
      scheduleDiscordMessageDeletion(i.message);
      return;
    } catch(error) {
      offer.processing=false;
      return i.reply({content:`⚠️ 回收失敗：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('batch_asset_remove:')&&i.guildId) {
    const [,token,action]=i.customId.split(':'),offer=batchAssetRemovalOffers.get(token);
    if(!offer||offer.guildId!==i.guildId) return i.reply({content:'這筆刪除確認已失效。',ephemeral:true});
    if(i.user.id!==offer.actorId||!i.memberPermissions?.has(PermissionFlagsBits.Administrator)) return i.reply({content:'只有提出這筆操作的管理員可以確認。',ephemeral:true});
    batchAssetRemovalOffers.delete(token);
    if(action==='cancel') return i.update({content:'已取消批量刪除。',embeds:[],components:[]});
    try {
      removeBatchAssets(i.guildId,offer.targetId,offer.items,offer.actorId,offer.reason);
      return i.update({content:`已刪除 <@${offer.targetId}> 的資產，並寫入帳務紀錄。\n${batchAssetDescription(offer.items)}`,embeds:[],components:[],allowedMentions:{parse:[]}});
    } catch(error) {
      return i.update({content:`批量刪除失敗：${error.message}`,embeds:[],components:[]});
    }
  }
  if(i.isButton() && i.customId.startsWith('asset_trade_') && i.guildId) {
    const [action,token]=i.customId.split(':'),offer=assetTradeOffers.get(token);
    if(!offer||offer.guildId!==i.guildId) return i.reply({content:'⚠️ 這筆資產交易已經失效。',ephemeral:true});
    if(action==='asset_trade_decline') {
      if(i.user.id!==offer.buyerId&&i.user.id!==offer.sellerId) return i.reply({content:'⚠️ 你不是這筆交易的參與者。',ephemeral:true});
      assetTradeOffers.delete(token);
      await i.deferUpdate();
      return i.message.delete().catch(()=>{});
    }
    if(i.user.id!==offer.buyerId) return i.reply({content:'⚠️ 只有指定買家能接受交易。',ephemeral:true});
    try {
      completeAssetTrade(i.guildId,offer.sellerId,offer.buyerId,offer.items,offer.price);
      assetTradeOffers.delete(token);
      return i.update({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('🤝 資產交易完成').setDescription(`買家：<@${offer.buyerId}>\n賣家：<@${offer.sellerId}>\n資產：\n${batchAssetDescription(offer.items)}\n成交價格：**${fmt(offer.price)}**\n\n金幣與資產已同步轉移。`)],components:[]});
    } catch(e) {
      assetTradeOffers.delete(token);
      return i.update({embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle('⚠️ 資產交易失敗').setDescription(e.message)],components:[]});
    }
  }
  if(i.isButton() && i.customId.startsWith('asset_market:') && i.guildId) {
    return i.reply({content:'ℹ️ 二手市場已關閉，所有舊刊登資產已自動退回原持有人。請改用 `/黑市拍賣` 匿名刊登、查看與競標。',ephemeral:true});
  }
  if(i.isButton() && i.customId.startsWith('dragon_gate:') && i.guildId) {
    const [,token,action]=i.customId.split(':'),game=dragonGateGames.get(token);
    if(!game) return i.reply({content:'⚠️ 這局射龍門已失效。',ephemeral:true});
    if(i.user.id!==game.userId) return i.reply({content:'⚠️ 只有下注玩家能做決定。',ephemeral:true});
    dragonGateGames.delete(token);
    if(action==='pass') {
      changeBalance(i.guildId,i.user.id,game.bet,'refund',i.user.id,'射龍門放棄射牌，退回下注');
      return i.update({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('🚪 射龍門｜選擇不射').setDescription(`門牌：**${cardText(game.a)}｜${cardText(game.b)}**\n你判斷風險太高，本局退回 ${fmt(game.bet)}。\n金庫：${fmt(balance(i.guildId,i.user.id))}`)],components:[]});
    }
    const shot=drawCard(),inside=shot.rank>game.a.rank&&shot.rank<game.b.rank,post=shot.rank===game.a.rank||shot.rank===game.b.rank;
    const payout=inside?game.bet*2:0,settlement=settleGamePayout(i.guildId,i.user.id,game.bet,payout,'射龍門',{allIn:game.allIn});
    const awarded=inside;
    const text=inside?'🎯 射中龍門！':post?'💥 撞柱！下注全失。':'❌ 沒有射中。';
    return i.update({embeds:[new EmbedBuilder().setColor(awarded?0x35C46A:0xD94A4A).setTitle('🚪 射龍門｜開出射牌').setDescription(`門牌：**${cardText(game.a)}｜${cardText(game.b)}**\n射牌：**${cardText(shot)}**\n\n${text}\n結算：${awarded?`獲得 ${fmt(settlement.credited)}`:`損失 ${fmt(game.bet)}`}${titleLuckNotice(settlement)}\n金庫：${fmt(balance(i.guildId,i.user.id))}`)],components:[]});
  }
  if(i.isButton() && i.customId.startsWith('jail_exit:') && i.guildId) {
    const [,releaseAtText,methodId]=i.customId.split(':'),expectedReleaseAt=Number(releaseAtText);
    if(!Number.isSafeInteger(expectedReleaseAt)) return i.reply({content:'⚠️ 這次小黑屋處置無效，請重新進行遊戲。',ephemeral:true});
    try {
      if(methodId==='bribe') {
        const result=bribeJailGuard(i.guildId,i.user.id,expectedReleaseAt);
        if(!result.released) return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle('💸 獄警沒收賄款！').setDescription(`獄警收走 **${fmt(JAIL_BRIBE_COST)}**，卻沒有替你開門。\n\n剩餘刑期：**${jailText(jailRemaining(i.guildId,i.user.id))}**\n金庫：${fmt(result.next)}`)]});
        return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('🔓 賄賂獄警成功！').setDescription(`獄警收下 **${fmt(JAIL_BRIBE_COST)}**，立即替你打開牢門。\n\n你已恢復自由。金庫：${fmt(result.next)}`)]});
      }
      const result=attemptJailExit(i.guildId,i.user.id,expectedReleaseAt,methodId);
      if(result.success) return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle(`🏃 ${result.method.label}成功！`).setDescription(`${result.method.successText}\n\n你已恢復自由。`)]});
      return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle(`🚨 ${result.method.label}失敗！`).setDescription(`${result.method.failureText}\n\n刑期增加 **${Math.floor(result.method.failureMs/60_000)} 分鐘**。目前剩餘：**${jailText(Math.max(0,result.releaseAt-Date.now()))}**。`)]});
    } catch(error) {
      return i.reply({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('mahjong_discard:') && i.guildId) {
    const token=i.customId.split(':')[1],game=mahjongRooms.get(token);
    if(!game||!['discard','claim'].includes(game.state)) return i.reply({content:'⚠️ 這局麻將已經結束或失效。',ephemeral:true});
    const currentId=game.players[game.turnIndex];
    if(game.state!=='discard') return i.reply({content:'⚠️ 現在正在等待其他玩家決定是否吃、碰、槓或胡。',ephemeral:true});
    if(i.user.id!==currentId) return i.reply({content:`⚠️ 現在輪到 ${mahjongPlayerLabel(currentId)} 出牌。`,ephemeral:true});
    const index=Number(i.values[0]);
    try { mahjongDiscard(game,currentId,index); }
    catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
    return i.update({embeds:[mahjongGameEmbed(game,`✅ ${mahjongPlayerLabel(currentId)} 打出 **${game.lastDiscard.tile}**。`)],components:mahjongGameRows(token,game)});
  }
  if(i.isButton() && (i.customId.startsWith('mahjong_claim:')||i.customId.startsWith('mahjong_self_hu:')) && i.guildId) {
    const [kind,gameToken,claimAction]=i.customId.split(':'),action=kind==='mahjong_self_hu'?'self_hu':claimAction,game=mahjongRooms.get(gameToken);
    if(!game||!['discard','claim'].includes(game.state)) return i.reply({content:'⚠️ 這局麻將已經結束或失效。',ephemeral:true});
    const finish=(winnerId,method)=>{const embed=settleMahjongGame(game,winnerId,method);mahjongRooms.delete(gameToken);return i.update({embeds:[embed],components:mahjongGameRows(gameToken,game,true)});};
    if(action==='self_hu') {
      const currentId=game.players[game.turnIndex];
      if(game.state!=='discard'||i.user.id!==currentId) return i.reply({content:'⚠️ 只有輪到自己出牌且已湊成牌型時，才能自摸。',ephemeral:true});
      if(!taiwanMahjongWin(game.hands.get(currentId),game.melds.get(currentId))) return i.reply({content:'⚠️ 目前尚未構成台式 16 張胡牌牌型。',ephemeral:true});
      return finish(currentId,'自摸');
    }
    if(game.state!=='claim') return i.reply({content:'⚠️ 現在沒有可叫的牌。',ephemeral:true});
    if(action==='pass') {
      const next=advanceMahjongTurn(game);
      if(next.finished) return finish(next.winnerId||null,next.method||'流局');
      return i.update({embeds:[mahjongGameEmbed(game,'⏭️ 全員過，進入下一家回合。')],components:mahjongGameRows(gameToken,game)});
    }
    try {
      const result=applyMahjongClaim(game,i.user.id,action);
      if(result.winnerId) return finish(result.winnerId,result.method);
      if(result.finished) return finish(null,'流局');
      return i.update({embeds:[mahjongGameEmbed(game,`✅ ${mahjongPlayerLabel(i.user.id)} ${action==='pong'?'碰牌':action==='kong'?'槓牌':'吃牌'}，請繼續出牌。`)],components:mahjongGameRows(gameToken,game)});
    } catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
  }
  if(i.isButton() && i.customId.startsWith('mahjong_') && i.guildId) {
    const [action,token]=i.customId.split(':'),room=mahjongRooms.get(token);
    if(!room||room.state!=='lobby') return i.reply({content:'⚠️ 這張麻將桌已經開始或關閉。',ephemeral:true});
    if(action==='mahjong_join') {
      if(room.players.includes(i.user.id)) return i.reply({content:'⚠️ 你已經在牌桌上。',ephemeral:true});
      if(room.players.length>=4) return i.reply({content:'⚠️ 牌桌已滿。',ephemeral:true});
      if(jailRemaining(i.guildId,i.user.id)||hospitalRemaining(i.guildId,i.user.id)) return i.reply({content:'⚠️ 你目前無法加入牌桌。',ephemeral:true});
      if(balance(i.guildId,i.user.id)<room.bet||stamina(i.guildId,i.user.id)<staminaCost(i.guildId,i.user.id,10)) return i.reply({content:'⚠️ 金幣或體力不足。',ephemeral:true});
      room.players.push(i.user.id);
      return i.reply({content:`🪑 你已入座（${room.players.length}/4）。`,ephemeral:true});
    }
    if(action!=='mahjong_start') return i.reply({content:'⚠️ 找不到這個麻將操作。',ephemeral:true});
    if(i.user.id!==room.ownerId) return i.reply({content:'⚠️ 只有開桌玩家能開始對局。',ephemeral:true});
    if(room.players.length<2) return i.reply({content:'⚠️ 至少需要 2 位玩家才能開始。',ephemeral:true});
    for(const id of room.players) {
      if(balance(i.guildId,id)<room.bet||stamina(i.guildId,id)<staminaCost(i.guildId,id,10)||jailRemaining(i.guildId,id)||hospitalRemaining(i.guildId,id)) return i.reply({content:`⚠️ <@${id}> 的狀態、金幣或體力不符合開局條件。`,ephemeral:true});
    }
    room.players.forEach(id=>{consumeStamina(i.guildId,id,10);changeBalance(i.guildId,id,-room.bet,'bet',id,'多人麻將下注');});
    Object.assign(room,createMahjongGame(i.guildId,room.ownerId,room.players,room.bet,'multi'));
    setTimeout(()=>{if(mahjongRooms.get(token)===room&&['discard','claim'].includes(room.state)) mahjongRooms.delete(token);},30*60*1000);
    return i.update({embeds:[mahjongGameEmbed(room,'莊家 17 張先出牌；其他座位（不足四人由電腦補位）摸 1 打 1。')],components:mahjongGameRows(token,room)});
  }
  if(i.isButton() && (i.customId.startsWith('team_join:')||i.customId.startsWith('team_decline:')) && i.guildId) {
    const [action,token]=i.customId.split(':'), invite=teamInvites.get(token);
    if(!invite) return i.reply({content:'⚠️ 這個隊伍邀請已失效。',ephemeral:true});
    if(i.user.id!==invite.userId) return i.reply({content:'⚠️ 只有受邀玩家可以回應。',ephemeral:true});
    teamInvites.delete(token);
    if(action==='team_decline') return i.update({content:`${i.user} 拒絕了隊伍邀請。`,embeds:[],components:[]});
    if(getTeam(i.guildId,i.user.id)) return i.update({content:'⚠️ 你已經在其他隊伍中。',embeds:[],components:[]});
    const team=db.prepare('SELECT * FROM teams WHERE id=? AND guild_id=?').get(invite.teamId,i.guildId);
    if(!team) return i.update({content:'⚠️ 隊伍已不存在。',embeds:[],components:[]});
    const count=db.prepare('SELECT COUNT(*) AS count FROM team_members WHERE guild_id=? AND team_id=?').get(i.guildId,team.id).count;
    if(count>=8) return i.update({content:'⚠️ 隊伍已滿（最多 8 人）。',embeds:[],components:[]});
    db.prepare('INSERT INTO team_members(guild_id,user_id,team_id) VALUES(?,?,?)').run(i.guildId,i.user.id,team.id);
    return i.update({content:`✅ ${i.user} 已加入 **${teamDisplayName(team)}**。`,embeds:[],components:[],allowedMentions:{parse:[]}});
  }
  if(i.isButton() && i.customId.startsWith('heist_tactical_shop:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token);
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 這次搶劫的戰術耗材準備階段已結束。',ephemeral:true});
    if(!heist.members.includes(i.user.id)) return i.reply({content:'⚠️ 只有本次劫匪隊伍成員可以選購戰術耗材。',ephemeral:true});
    const row=heistTacticalItemRow(token,heist);
    if(!row) return i.reply({content:'✅ 本次行動的五種戰術耗材都已備齊。每類全隊限購 1 次，將在本次搶劫自動消耗。',ephemeral:true});
    return i.reply({content:`🧨 **本次搶劫限定｜戰術耗材**\n每類全隊限購 **1 次**，由購買的劫匪支付金幣；不會放入背包、不能在平時購買，行動結束即自動作廢。\n\n目前配置：${heistTacticalSummary(heist)}`,components:[row],ephemeral:true,allowedMentions:{parse:[]}});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('heist_tactical_item:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token),itemId=i.values[0];
    try {
      const result=buyHeistTacticalItem(i.guildId,heist,i.user.id,itemId);
      const row=heistTacticalItemRow(token,heist);
      return i.update({content:`✅ 已購入 **${result.item.name}**，支付 **${fmt(result.item.price)}**。\n${result.item.description}\n\n本次配置：${heistTacticalSummary(heist)}\n你的金庫：${fmt(result.next)}\n\n此耗材只限本次搶劫，任務結束後自動作廢。`,components:row?[row]:[],allowedMentions:{parse:[]}});
    } catch(error) {
      return i.reply({content:`⚠️ 戰術耗材購買失敗：${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('heist_vehicle:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token),assetId=i.values[0];
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 這次搶劫的載具準備階段已結束。',ephemeral:true});
    if(i.user.id!==heist.leaderId) return i.reply({content:'⚠️ 只有隊長可以決定本次逃跑載具。',ephemeral:true});
    if(assetId==='default') heist.vehicleId=null;
    else {
      const owned=ownedHeistVehicles(i.guildId,i.user.id).some(row=>row.asset_id===assetId);
      if(!owned) return i.reply({content:'⚠️ 你目前沒有這項載具，或它已經不在車庫中。',ephemeral:true});
      heist.vehicleId=assetId;
    }
    const name=selectedHeistVehicleName(heist),bonus=selectedHeistVehicleBonus(heist);
    return i.reply({content:`✅ 本次逃跑載具已設定為 **${name}**，實際搶劫成功率加成 **+${bonus}%**。${heist.vehicleId?'載具必須保留到任務執行時；若先行出售，將自動改用預設接應車。':'本次不套用私人載具增益。'}`,ephemeral:true});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('heist_weapon_category:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token),sectionKey=i.values[0],section=heistWeaponSections[sectionKey];
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 這次搶劫的裝備階段已結束。',ephemeral:true});
    if(!heist.members.includes(i.user.id)&&!heist.police.has(i.user.id)) return i.reply({content:'⚠️ 你尚未加入本次劫匪或警方陣營。',ephemeral:true});
    if(!section) return i.reply({content:'⚠️ 找不到這個武器分類。',ephemeral:true});
    const weaponRow=heistWeaponSelectionRow(token,sectionKey,i.guildId,i.user.id);
    if(!weaponRow) return i.reply({
      content:`⚠️ 你的軍械庫目前沒有 **${section.label}**。\n請先使用 \`/玩法\`，到「武器與彈藥」分類購買槍枝。`,
      ephemeral:true
    });
    return i.reply({
      content:`${section.emoji} 以下只顯示你已擁有的 **${section.label}**；沒有彈藥的槍枝仍會顯示，但必須補充彈藥後才能裝備：`,
      components:[weaponRow],
      ephemeral:true
    });
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('heist_weapon:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token),weapon=i.values[0];
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 這次搶劫的裝備階段已結束。',ephemeral:true});
    const definition=heistWeapons[weapon];
    if(!definition) return i.reply({content:'⚠️ 找不到這項槍枝。',ephemeral:true});
    if(assetQuantity(i.guildId,i.user.id,definition.assetId)<1) return i.reply({content:`⚠️ 你尚未持有 ${definition.name}。請先使用 \`/玩法\`，到「武器與彈藥」分類購買。`,ephemeral:true});
    const ammo=assetQuantity(i.guildId,i.user.id,definition.ammoId);
    if(ammo<1) return i.reply({content:`⚠️ 你沒有 ${assetCatalog[definition.ammoId].name}。請先到資產商城補充彈藥。`,ephemeral:true});
    if(heist.members.includes(i.user.id)) heist.weapons.set(i.user.id,weapon);
    else if(heist.police.has(i.user.id)) heist.policeWeapons.set(i.user.id,weapon);
    else return i.reply({content:'⚠️ 你尚未加入本次劫匪或警方陣營。',ephemeral:true});
    const side=heist.members.includes(i.user.id)?'劫匪':'警方';
    return i.reply({content:`✅ 你以 **${side}**身分裝備 ${definition.name}。\n對應彈藥庫存：**${ammo} 箱**｜行動開始時消耗 **1 箱**；武器本身不會消失。準備結束前可重新選擇。`,ephemeral:true});
  }
  if(i.isButton() && i.customId.startsWith('heist_informant:') && i.guildId) {
    const [,token,choice]=i.customId.split(':'),heist=activeHeists.get(token);
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 警方招募線人的階段已結束。',ephemeral:true});
    if(!heist.members.includes(i.user.id)) return i.reply({content:'⚠️ 只有本次劫匪隊伍成員會收到警方詢問。',ephemeral:true});
    if(Date.now()>=heist.factionDeadline&&!heist.factionLocked) {
      heist.members.filter(id=>!heist.informantChoices.has(id)).forEach(id=>heist.informantChoices.set(id,false));
      heist.factionLocked=true;
    }
    if(heist.factionLocked) return i.reply({content:'⏰ 一分鐘選擇期限已結束，陣營已鎖定，無法再變更。',ephemeral:true});
    const accepted=choice==='yes';
    heist.informantChoices.set(i.user.id,accepted);
    if(accepted) heist.informants.add(i.user.id); else heist.informants.delete(i.user.id);
    return i.reply({content:accepted?`🕵️ 你已秘密答應成為警方線人。你的身分不會在行動前公開；若警方成功阻止搶劫，你不會入獄，並可獲得 **${fmt(TEAM_HEIST_INFORMANT_REWARD)}** 警方秘密獎金。`:'🤐 你拒絕了警方招募，決定忠於劫匪隊伍。',ephemeral:true});
  }
  if(i.isButton() && i.customId.startsWith('heist_scout:') && i.guildId) {
    const [,token,focus='menu']=i.customId.split(':'),heist=activeHeists.get(token);
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 這次行動的偵查階段已結束。',ephemeral:true});
    if(!heist.members.includes(i.user.id)) return i.reply({content:'⚠️ 只有本次劫匪隊伍可以進行偵查。',ephemeral:true});
    if(focus==='menu') return i.reply({content:'🔎 情報來源有限，只能優先追一條線。請選擇要相信哪一份情報：',components:[new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`heist_scout:${token}:vault`).setLabel('追查金庫貨單').setEmoji('💼').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`heist_scout:${token}:police`).setLabel('竊聽警方電台').setEmoji('📻').setStyle(ButtonStyle.Danger)
    )],ephemeral:true});
    if(!['vault','police'].includes(focus)) return i.reply({content:'⚠️ 找不到這條情報線。',ephemeral:true});
    if(heist.scoutFocus) return i.reply({content:`⚠️ 本次已優先採用「${heist.scoutFocus==='vault'?'金庫貨單':'警方電台'}」情報；另一條線已因時間不足失效。`,ephemeral:true});
    heist.scoutFocus=focus; heist.vaultScouted=true;
    const bank=heistBanks[heist.bankId],map=heistMaps[heist.mapId];
    if(focus==='vault') {
      const vault=heistVaultContents[heist.vaultId],hot=heistIsHot(heist.bankId);
      const estimatedLoot=vault.fixedReward||(bank.sundayOnly?heistBasePool(i.guildId,heist.bankId):Math.floor(bank.reward*map.rewardMultiplier*vault.rewardMultiplier*(hot?2:1)));
      const estimate=vault.fixedReward||teamHeistTotalPayout(Math.floor(estimatedLoot*heistHeatLootMultiplier(heist.heatLevel||0)),heist.members.length);
      const low=Math.max(0,Math.floor(estimate*0.85/1000)*1000),high=Math.ceil(estimate*1.15/1000)*1000;
      const embed=new EmbedBuilder().setColor(0xD4AF37).setTitle('💼 不完整金庫貨單').setDescription(`貨單顯示目標可能是 **${vault.name}**。情報員只取得了部分頁面；實際內容與撤離時機仍可能改變。\n\n${vault.description}`).addFields(
        {name:'📦 預估總獎池',value:`${fmt(low)} ～ ${fmt(high)}`,inline:true},
        {name:'🗺️ 目標',value:`${bank.name}\n${map.name}`,inline:true},
        {name:'⚠️ 情報可信度',value:'中等｜不公開精確倍率',inline:false}
      );
      return i.reply({...heistScenePayload(embed,heist.bankId==='central_museum'?heist.museumScene:vault.scene),ephemeral:true});
    }
    const npcPressure=heistNpcPolicePressure(heist),pressureBand=npcPressure<=3?'偏低':npcPressure<=7?'中等':'偏高';
    const embed=new EmbedBuilder().setColor(0xE53935).setTitle('📻 不完整警方電台').setDescription(`斷續通話指出，目標周邊的固定警力屬於 **${pressureBand}** 等級。玩家警方的實際部署、線人與追捕載具仍在雜訊中，無法確認。`).addFields(
      {name:'🚓 NPC 基礎警力',value:`約 -${Math.max(1,npcPressure-2)}% ～ -${npcPressure+2}%`,inline:true},
      {name:'⚠️ 情報可信度',value:'中等｜未包含玩家部署',inline:true},
      {name:'🗺️ 目標',value:`${bank.name}\n${map.name}`,inline:false}
    );
    return i.reply({...heistScenePayload(embed,heist.museumScene||'planning'),ephemeral:true});
  }
  if(i.isButton() && i.customId.startsWith('heist_status:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token);
    if(!heist) return i.reply({content:'⚠️ 這次搶劫計畫已失效。',ephemeral:true});
    if(i.user.id!==heist.leaderId) return i.reply({content:'⚠️ 只有隊長可以查看全隊準備狀態。',ephemeral:true});
    return i.reply({content:heistCaptainStatus(heist),ephemeral:true,allowedMentions:{parse:[]}});
  }
  if(i.isButton() && i.customId.startsWith('heist_police_join:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token);
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 本次警方招募已結束。',ephemeral:true});
    if(heist.members.includes(i.user.id)) return i.reply({content:'⚠️ 劫匪隊伍成員只能選擇是否成為秘密線人，不能公開加入警方。',ephemeral:true});
    if(heist.police.has(i.user.id)) return i.reply({content:'⚠️ 你已加入本次警方陣營，請完成槍枝、行動、戰術與追捕載具選擇。',ephemeral:true});
    if(heist.police.size>=8) return i.reply({content:'⚠️ 警方陣營已滿（最多 8 人）。',ephemeral:true});
    if(jailRemaining(i.guildId,i.user.id)||hospitalRemaining(i.guildId,i.user.id)) return i.reply({content:'⚠️ 你目前無法參與警方行動。',ephemeral:true});
    if(stamina(i.guildId,i.user.id)<staminaCost(i.guildId,i.user.id,10)) return i.reply({content:'⚠️ 加入警方需要至少 10 點體力。',ephemeral:true});
    heist.police.add(i.user.id);
    return i.reply({content:'🚓 你已加入警方陣營！請選擇槍枝、警方行動、秘密部署戰術與追捕載具。四項都完成後才算準備完成。',ephemeral:true});
  }
  if(i.isButton() && i.customId.startsWith('heist_police_tactic_menu:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token);
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 本次警方戰術部署已結束。',ephemeral:true});
    if(!heist.police.has(i.user.id)) return i.reply({content:'⚠️ 請先加入警方陣營，才能部署警方戰術。',ephemeral:true});
    return i.reply({
      content:'🗺️ 請秘密選擇本次警方戰術與追捕載具。劫匪在鎖定逃跑路線前不會知道你的部署。',
      components:[
        heistPoliceTacticRow(token,heist.policeTactics.get(i.user.id)),
        heistPoliceVehicleRow(token,heist.policeVehicles.get(i.user.id))
      ],
      ephemeral:true
    });
  }
  if(i.isButton() && i.customId.startsWith('heist_police_action:') && i.guildId) {
    const [,token,action]=i.customId.split(':'),heist=activeHeists.get(token);
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 本次警方行動選擇已結束。',ephemeral:true});
    if(!heist.police.has(i.user.id)) return i.reply({content:'⚠️ 請先點擊「加入警方阻止搶劫」，才能選擇警方行動。',ephemeral:true});
    if(!['confront','reinforce'].includes(action)) return i.reply({content:'⚠️ 找不到這個警方行動。',ephemeral:true});
    heist.policeActions.set(i.user.id,action);
    return i.reply({content:action==='confront'?`🛡️ 你決定正面對抗劫匪！本次行動提供 ${TEAM_HEIST_POLICE_CONFRONT_PRESSURE}% 警方壓制力，若成功阻止搶劫可獲得警方獎金。`:`📢 你已呼叫增援！本次行動提供 ${TEAM_HEIST_POLICE_REINFORCE_PRESSURE}% 警方壓制力，若成功阻止搶劫可獲得警方獎金。`,ephemeral:true});
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('heist_police_tactic:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token),tacticId=i.values[0];
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 本次警方戰術部署已結束。',ephemeral:true});
    if(!heist.police.has(i.user.id)) return i.reply({content:'⚠️ 你尚未加入警方陣營。',ephemeral:true});
    const tactic=heistPoliceTactics[tacticId];
    if(!tactic) return i.reply({content:'⚠️ 找不到這項警方戰術。',ephemeral:true});
    heist.policeTactics.set(i.user.id,tacticId);
    return i.update({
      content:`✅ 已秘密部署 **${tactic.name}**\n${tactic.description}\n\n請繼續選擇追捕載具。`,
      components:[
        heistPoliceTacticRow(token,tacticId),
        heistPoliceVehicleRow(token,heist.policeVehicles.get(i.user.id))
      ]
    });
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('heist_police_vehicle:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token),vehicleId=i.values[0];
    if(!heist||heist.lobbyClosed) return i.reply({content:'⚠️ 本次警方載具部署已結束。',ephemeral:true});
    if(!heist.police.has(i.user.id)) return i.reply({content:'⚠️ 你尚未加入警方陣營。',ephemeral:true});
    const vehicle=heistPoliceVehicles[vehicleId];
    if(!vehicle) return i.reply({content:'⚠️ 找不到這輛警方載具。',ephemeral:true});
    heist.policeVehicles.set(i.user.id,vehicleId);
    return i.update({
      content:`✅ 已調派 **${vehicle.name}**\n${vehicle.description}${heist.policeTactics.has(i.user.id)?'':'\n\n請繼續選擇警方戰術。'}`,
      components:[
        heistPoliceTacticRow(token,heist.policeTactics.get(i.user.id)),
        heistPoliceVehicleRow(token,vehicleId)
      ]
    });
  }
  if(i.isButton() && i.customId.startsWith('heist_prep:') && i.guildId) {
    const token=i.customId.split(':')[1], heist=activeHeists.get(token);
    if(!heist) return i.reply({content:'⚠️ 這次搶劫計畫已失效。',ephemeral:true});
    if(!heist.members.includes(i.user.id)) return i.reply({content:'⚠️ 你不是這支隊伍的成員。',ephemeral:true});
    heist.ready.add(i.user.id);
    if(heist.ready.size<heist.members.length) return i.reply({content:`🧰 你已完成事前準備（${heist.ready.size}/${heist.members.length}）。`,ephemeral:true});
    const {missingFaction:missingChoices,missingWeapons,missingPoliceWeapons,missingPoliceActions,missingPoliceTactics,missingPoliceVehicles}=heistReadiness(heist);
    if(missingChoices.length||missingWeapons.length||missingPoliceWeapons.length||missingPoliceActions.length||missingPoliceTactics.length||missingPoliceVehicles.length) {
      return i.reply({content:`⚠️ 尚不能結束準備：\n• 未回覆線人邀請：${missingChoices.length} 人\n• 劫匪未選槍枝：${missingWeapons.length} 人\n• 警方未選槍枝：${missingPoliceWeapons.length} 人\n• 警方未選擇行動：${missingPoliceActions.length} 人\n• 警方未部署戰術：${missingPoliceTactics.length} 人\n• 警方未選擇載具：${missingPoliceVehicles.length} 人\n\n完成後任一劫匪再按一次「完成事前準備」。`,ephemeral:true});
    }
    heist.lobbyClosed=true;
    const schemeRow=new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`heist_scheme:${token}:deception`).setLabel('瞞天過海').setEmoji('🎭').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`heist_scheme:${token}:force`).setLabel('勇猛強闖').setEmoji('💥').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`heist_scheme:${token}:clever`).setLabel('機智智取').setEmoji('🧠').setStyle(ButtonStyle.Success)
    );
    const schemeEmbed=new EmbedBuilder().setColor(0xF5B942).setTitle('✅ 警匪雙方準備完成').setDescription(`目標：**${heistBanks[heist.bankId].name}**\n地圖：**${heistMaps[heist.mapId].name}**\n情報線：**${heist.scoutFocus==='vault'?'金庫貨單（不完整）':heist.scoutFocus==='police'?'警方電台（不完整）':'尚未偵查'}**\n劫匪：**${heist.members.length}/8**｜警方：**${heist.police.size}/8**\n\n隊長 <@${heist.leaderId}> 請選擇搶劫方案：\n🎭 **瞞天過海**：成功率 +5%，收益 ×0.9\n💥 **勇猛強闖**：成功率 -3%，收益 ×1.4\n🧠 **機智智取**：成功率 +2%，收益 ×1.1`);
    return i.update({...heistScenePayload(schemeEmbed,heist.museumScene||'planning'),components:[heistPrepRow(token,true),schemeRow]});
  }
  if(i.isButton() && i.customId.startsWith('heist_scheme:') && i.guildId) {
    const [,token,scheme]=i.customId.split(':'), heist=activeHeists.get(token);
    if(!heist) return i.reply({content:'⚠️ 這次搶劫計畫已失效。',ephemeral:true});
    if(i.user.id!==heist.leaderId) return i.reply({content:'⚠️ 只有隊長能選擇搶劫方案。',ephemeral:true});
    heist.scheme=scheme;
    const schemeNames={deception:'🎭 瞞天過海',force:'💥 勇猛強闖',clever:'🧠 機智智取'};
    const planRow=new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`heist_plan:${token}:car`).setLabel('接應車輛').setEmoji('🚗').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`heist_plan:${token}:sewer`).setLabel('下水道撤離').setEmoji('🕳️').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`heist_plan:${token}:helicopter`).setLabel('直升機撤離').setEmoji('🚁').setStyle(ButtonStyle.Danger)
    );
    const planEmbed=new EmbedBuilder().setColor(0x607D8B).setTitle('📋 搶劫方案已確定').setDescription(`方案：**${schemeNames[scheme]}**\n\n接下來請選擇逃跑計畫：\n🚗 接應車輛：穩定，無加成\n🕳️ 下水道：成功率 +3%\n🚁 直升機：成功率 +5%`);
    const planScene=heist.bankId==='central_museum'
      ? (scheme==='clever'?'museum_clever':heist.museumScene)
      : (scheme==='deception'?'deception_uniform':'planning');
    return i.update({...heistScenePayload(planEmbed,planScene),components:[planRow]});
  }
  if(i.isButton() && i.customId.startsWith('heist_plan:') && i.guildId) {
    const [,token,plan]=i.customId.split(':'), heist=activeHeists.get(token);
    if(!heist) return i.reply({content:'⚠️ 這次搶劫計畫已失效。',ephemeral:true});
    if(i.user.id!==heist.leaderId) return i.reply({content:'⚠️ 只有隊長能決定逃跑路線。',ephemeral:true});
    if(!heist.scheme) return i.reply({content:'⚠️ 請先選擇搶劫方案。',ephemeral:true});
    heist.plan=plan;
    const planNames={car:'🚗 接應車輛',sewer:'🕳️ 下水道撤離',helicopter:'🚁 直升機撤離'}, planBonus={car:0,sewer:3,helicopter:5};
    const schemeNames={deception:'🎭 瞞天過海',force:'💥 勇猛強闖',clever:'🧠 機智智取'},schemeBonus={deception:5,force:-3,clever:2};
    const vehicleBonus=selectedHeistVehicleBonus(heist),vehicleName=selectedHeistVehicleName(heist),petHeistBonus=teamPetHeistBonus(heist),hideoutBonus=hideoutHeistChanceBonus(heist.guildId,heist.leaderId);
    const combat=heistCombatModifiers(heist),map=heistMaps[heist.mapId];
    const effectiveVehicleBonus=Math.max(0,vehicleBonus-combat.vehicleSuppression);
    const effectiveHideoutBonus=Math.max(0,hideoutBonus-combat.hideoutSuppression);
    const normalSuccessCap=TEAM_HEIST_SUCCESS_RATE_CAP+weeklyHeistBonus()+effectiveVehicleBonus+petHeistBonus+effectiveHideoutBonus+combat.robberFirepower+combat.escapeChanceBonus;
    const chance=Math.min(heistSuccessRateCap(heistBanks[heist.bankId],normalSuccessCap),Math.max(1,heistBanks[heist.bankId].baseChance+(heist.members.length-1)*TEAM_HEIST_MEMBER_CHANCE_BONUS+planBonus[plan]+schemeBonus[heist.scheme]+weeklyHeistBonus()+effectiveVehicleBonus+petHeistBonus+effectiveHideoutBonus+map.chance+combat.robberFirepower+combat.escapeChanceBonus-combat.policePressure-(heist.heatLevel||0)*HEIST_HEAT_CHANCE_PENALTY));
    const responseRow=new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`heist_police:${token}:counter`).setLabel('反擊警察').setEmoji('🔫').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`heist_police:${token}:evade`).setLabel('專心逃跑').setEmoji('🏃').setStyle(ButtonStyle.Success)
    );
    const responseEmbed=new EmbedBuilder().setColor(0xE53935).setTitle('🚓 遭遇警方時如何應對？').setDescription(`目標：**${heistBanks[heist.bankId].name}**\n地圖：**${map.name}**（${map.chance>=0?'+':''}${map.chance}%）\n搶劫方案：**${schemeNames[heist.scheme]}**\n逃跑路線：**${planNames[plan]}**\n逃跑載具：**${vehicleName}**\n載具增益：**+${effectiveVehicleBonus}%**${combat.vehicleSuppression?`（追蹤器壓制 ${combat.vehicleSuppression}%）`:''}\n同行寵物增益：**+${petHeistBonus.toFixed(1)}%**\n隊長藏身處增益：**+${effectiveHideoutBonus}%**${combat.hideoutSuppression?`（追蹤器壓制 ${combat.hideoutSuppression}%）`:''}\n劫匪槍枝火力：**+${combat.robberFirepower}%**\n戰術耗材：**${heistTacticalSummary(heist)}**\n煙霧彈撤離加成：**+${combat.escapeChanceBonus}%**\n警方正面對抗：**${combat.confrontingPolice} 人**（壓制 -${combat.confrontationPressure}%）\n警方呼叫增援：**${combat.reinforcingPolice} 人**（壓制 -${combat.reinforcementPressure}%）\n警方武器壓制：**-${combat.policeWeaponPressure}%**\n警方戰術：**${heistPoliceTacticSummary(heist)}**（壓制 -${combat.tacticalPressure}%）\n警方載具：**${heistPoliceVehicleSummary(heist)}**（壓制 -${combat.policeVehiclePressure}%）\nNPC 基礎警力：**${combat.npcPolicePressure}%**\n警方與線人總壓力：**-${combat.policePressure}%**\n${heistHeatSummary(heist.heatLevel||0)}\n目前成功率：**${chance}%**\n\n🔫 **反擊警察**：成功率 +8%，但有 20% 機率引來特勤增援\n🏃 **專心逃跑**：沒有額外風險`);
    return i.update({...heistScenePayload(responseEmbed,heist.museumScene||'planning'),components:[responseRow]});
  }
  if(i.isButton() && i.customId.startsWith('heist_police:') && i.guildId) {
    const [,token,strategy]=i.customId.split(':'),heist=activeHeists.get(token);
    if(!heist) return i.reply({content:'⚠️ 這次搶劫計畫已失效。',ephemeral:true});
    if(i.user.id!==heist.leaderId) return i.reply({content:'⚠️ 只有隊長能決定如何應對警察。',ephemeral:true});
    heist.policeStrategy=strategy;
    if(heist.casinoSecurityRequired&&!heist.securityDefeated) {
      if(heist.securityHp===null) heist.securityHp=casinoSecurityMaxHp(heist);
      const securityRow=new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`heist_security:${token}`).setLabel('使用武器擊倒保全').setEmoji('🔫').setStyle(ButtonStyle.Danger)
      );
      const securityEmbed=new EmbedBuilder().setColor(0xD94A4A).setTitle('🛡️ 強化賭場保全攔截！').setDescription(`隊伍抵達賭場中央寶庫入口，新編制重裝保全與防爆閘門已封鎖通道。\n\n保全耐久：**${heist.securityHp}/${casinoSecurityMaxHp(heist)}**\n全隊已攜帶武器：**${heist.members.length} 把**\n\n⚠️ 必須使用事前選擇的武器將保全擊倒，才能進入下一階段。首次開火時會消耗每位參戰者的對應彈藥箱 ×1，武器會永久保留。`);
      return i.update({...heistScenePayload(securityEmbed,'assault'),components:[securityRow]});
    }
    return i.update({...heistScenePayload(heistLootChoiceEmbed(heist),heist.museumScene||'planning'),components:[heistLootChoiceRow(token,heist)]});
  }
  if(i.isButton() && i.customId.startsWith('heist_security:') && i.guildId) {
    const token=i.customId.split(':')[1],heist=activeHeists.get(token);
    if(!heist) return i.reply({content:'⚠️ 這次搶劫計畫已失效。',ephemeral:true});
    if(i.user.id!==heist.leaderId) return i.reply({content:'⚠️ 只有隊長能指揮隊伍攻擊賭場保全。',ephemeral:true});
    if(!heist.casinoSecurityRequired) return i.reply({content:'⚠️ 本次行動沒有賭場保全關卡。',ephemeral:true});
    if(!heist.policeStrategy) return i.reply({content:'⚠️ 請先完成警方應對計畫。',ephemeral:true});
    if(heist.securityDefeated) return i.reply({content:'✅ 賭場保全已經被擊倒，可以執行搶劫。',ephemeral:true});
    if(heist.members.some(memberId=>!heistWeapons[heist.weapons.get(memberId)])) return i.reply({content:'⚠️ 全隊必須攜帶有效武器，才能突破賭場保全。',ephemeral:true});
    if(!heist.ammunitionConsumed) {
      heist.ammoConsumed=consumeHeistAmmunition(i.guildId,heist);
      heist.ammunitionConsumed=true;
    }
    if(heist.securityHp===null) heist.securityHp=casinoSecurityMaxHp(heist);
    const attack=casinoSecurityAttack(heist);
    heist.securityRounds+=1;
    heist.securityHp=Math.max(0,heist.securityHp-attack.damage);
    heist.securityDefeated=heist.securityHp<=0;
    const rows=heist.securityDefeated
      ? [heistLootChoiceRow(token,heist)]
      : [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`heist_security:${token}`).setLabel('繼續使用武器攻擊').setEmoji('🔫').setStyle(ButtonStyle.Danger))];
    const weaponSummary=[...new Set(attack.weapons.map(weapon=>weapon.name))].join('、');
    const embed=new EmbedBuilder()
      .setColor(heist.securityDefeated?0x35C46A:0xE53935)
      .setTitle(heist.securityDefeated?'✅ 賭場保全已擊倒！':'🛡️ 賭場保全仍在阻擋！')
      .setDescription(`使用武器：${weaponSummary}\n全隊武器火力：**${attack.firepower}**\n本輪傷害：**${attack.damage}**${attack.critical?'｜💥 弱點重擊！':''}\n保全耐久：**${heist.securityHp}/${casinoSecurityMaxHp(heist)}**\n交戰輪數：**${heist.securityRounds}**\n\n${heist.securityDefeated?'通往賭場中央寶庫的道路已經打開；請選擇見好就收或加碼搜刮。':'保全尚未倒下，下一步仍被鎖定；必須繼續使用武器壓制。'}`);
    return i.update({...heistScenePayload(embed,'assault'),components:rows});
  }
  if(i.isButton() && i.customId.startsWith('heist_loot:') && i.guildId) {
    const [,token,choice]=i.customId.split(':'),heist=activeHeists.get(token);
    if(!heist) return i.reply({content:'⚠️ 這次搶劫計畫已失效。',ephemeral:true});
    if(i.user.id!==heist.leaderId) return i.reply({content:'⚠️ 只有隊長能決定是否加碼搜刮。',ephemeral:true});
    if(!['safe','push'].includes(choice)) return i.reply({content:'⚠️ 找不到這個戰利品策略。',ephemeral:true});
    if(choice==='push'&&(heistVaultContents[heist.vaultId]?.fixedReward||heistBanks[heist.bankId]?.sundayOnly)) return i.reply({content:'⚠️ 週日寶庫與固定地契沿用原本結算規則，沒有額外可搜刮的戰利品。',ephemeral:true});
    heist.lootChoice=choice;
    const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`heist_execute:${token}`).setLabel('執行搶劫').setEmoji('💰').setStyle(choice==='push'?ButtonStyle.Danger:ButtonStyle.Success));
    const choiceText=choice==='push'?`💎 加碼搜刮｜普通戰利品 +${Math.round((HEIST_PUSH_LOOT_MULTIPLIER-1)*100)}%，最終成功率 -${HEIST_PUSH_CHANCE_PENALTY}%`:'🧳 見好就收｜不額外降低成功率';
    const finalPlanEmbed=new EmbedBuilder().setColor(choice==='push'?0xD94A4A:0x35C46A).setTitle('✅ 最終行動計畫完成').setDescription(`警方應對：**${heist.policeStrategy==='counter'?'🔫 反擊警察':'🏃 專心逃跑'}**\n逃跑載具：**${selectedHeistVehicleName(heist)}**（成功率 +${selectedHeistVehicleBonus(heist)}%）\n戰術耗材：**${heistTacticalSummary(heist)}**\n戰利品策略：**${choiceText}**\n${heistHeatSummary(heist.heatLevel||0)}\n\n隊長可以開始行動。`);
    return i.update({...heistScenePayload(finalPlanEmbed,heist.museumScene||'planning'),components:[row]});
  }
  if(i.isButton() && i.customId.startsWith('heist_execute:') && i.guildId) {
    const token=i.customId.split(':')[1], heist=activeHeists.get(token);
    if(!heist) return i.reply({content:'⚠️ 這次搶劫計畫已失效。',ephemeral:true});
    if(i.user.id!==heist.leaderId) return i.reply({content:'⚠️ 只有隊長能執行搶劫。',ephemeral:true});
    if(!heist.scheme||!heist.plan||!heist.policeStrategy||!heist.lootChoice) return i.reply({content:'⚠️ 搶劫方案、逃跑計畫、警方應對或戰利品策略尚未完成。',ephemeral:true});
    if(heist.casinoSecurityRequired&&!heist.securityDefeated) return i.reply({content:'🛡️ 賭場保全仍在阻擋寶庫入口，必須先使用武器將保全擊倒。',ephemeral:true});
    for(const memberId of heist.members) {
      if(jailRemaining(i.guildId,memberId)||hospitalRemaining(i.guildId,memberId)) return i.reply({content:`⚠️ <@${memberId}> 目前無法行動，計畫取消。`,ephemeral:true});
      if(stamina(i.guildId,memberId)<staminaCost(i.guildId,memberId,heist.robberStaminaCost)) return i.reply({content:`⚠️ <@${memberId}> 體力不足 ${staminaCost(i.guildId,memberId,heist.robberStaminaCost)}，計畫取消。`,ephemeral:true});
    }
    for(const policeId of heist.police) {
      if(jailRemaining(i.guildId,policeId)||hospitalRemaining(i.guildId,policeId)) return i.reply({content:`⚠️ 警方成員 <@${policeId}> 目前無法行動，請重新發起計畫。`,ephemeral:true});
      if(stamina(i.guildId,policeId)<staminaCost(i.guildId,policeId,10)) return i.reply({content:`⚠️ 警方成員 <@${policeId}> 體力不足，請重新發起計畫。`,ephemeral:true});
    }
    if(!heist.ammunitionConsumed) {
      heist.ammoConsumed=consumeHeistAmmunition(i.guildId,heist);
      heist.ammunitionConsumed=true;
    }
    heist.members.forEach(memberId=>consumeStamina(i.guildId,memberId,heist.robberStaminaCost));
    heist.police.forEach(policeId=>consumeStamina(i.guildId,policeId,10));
    const planBonus={car:0,sewer:3,helicopter:5}[heist.plan],schemeBonus={deception:5,force:-3,clever:2}[heist.scheme];
    const schemeMultiplier={deception:0.9,force:1.4,clever:1.1}[heist.scheme];
    const counterBonus=heist.policeStrategy==='counter'?8:0;
    const policeReinforcements=heist.policeStrategy==='counter'&&Math.random()<0.20;
    const vehicleBonus=selectedHeistVehicleBonus(heist),vehicleName=selectedHeistVehicleName(heist),petHeistBonus=teamPetHeistBonus(heist),hideoutBonus=hideoutHeistChanceBonus(heist.guildId,heist.leaderId);
    const combat=heistCombatModifiers(heist),map=heistMaps[heist.mapId],vault=heistVaultContents[heist.vaultId];
    const effectiveVehicleBonus=Math.max(0,vehicleBonus-combat.vehicleSuppression);
    const effectiveHideoutBonus=Math.max(0,hideoutBonus-combat.hideoutSuppression);
    const isMuseumTarget=heist.bankId==='central_museum';
    const museumInteriorScenes=new Set(['approach','assault','deception_uniform',null]);
    const heistStagePayload=(embed,scene)=>heistScenePayload(embed,isMuseumTarget&&museumInteriorScenes.has(scene)?heist.museumScene:scene);
    const casinoSecurityPenalty=heist.casinoSecurityRequired?CASINO_SECURITY_ESCAPE_PENALTY:0;
    const normalSuccessCap=TEAM_HEIST_SUCCESS_RATE_CAP+weeklyHeistBonus()+counterBonus+effectiveVehicleBonus+petHeistBonus+effectiveHideoutBonus+combat.robberFirepower+combat.escapeChanceBonus;
    const successRateCap=heistSuccessRateCap(heistBanks[heist.bankId],normalSuccessCap);
    const heatPenalty=(heist.heatLevel||0)*HEIST_HEAT_CHANCE_PENALTY,lootRiskPenalty=heist.lootChoice==='push'?HEIST_PUSH_CHANCE_PENALTY:0;
    const chance=Math.min(successRateCap,Math.max(1,heistBanks[heist.bankId].baseChance+(heist.members.length-1)*TEAM_HEIST_MEMBER_CHANCE_BONUS+planBonus+schemeBonus+counterBonus+weeklyHeistBonus()+effectiveVehicleBonus+petHeistBonus+effectiveHideoutBonus+map.chance+combat.robberFirepower+combat.escapeChanceBonus-combat.policePressure-casinoSecurityPenalty-heatPenalty-lootRiskPenalty));
    const schemeScenes=isMuseumTarget?{
      deception:['🎭 全隊換上策展與維修人員制服，偽造的閉館工作證順利通過第一道門。','📦 仿製展品被送入館藏區，保全暫時沒有察覺真正的作品已遭調包。'],
      force:['💥 隊伍正面突破美術館側門，警報聲瞬間響徹整棟建築！','🛡️ 隊員壓制保全、強行切開展櫃與典藏庫，時間正在快速流逝。'],
      clever:['🧠 隊員入侵美術館監控系統，攝影機畫面被替換成預先錄製的影像。','🔐 偽造典藏授權碼通過驗證，館藏區防盜門正在安靜地開啟。']
    }:{
      deception:['🎭 全隊換上運鈔人員制服，偽造的通行文件順利通過第一道門。','📦 假運鈔箱被送進金庫區，警衛暫時沒有察覺異狀。'],
      force:['💥 隊伍正面突破銀行大門，警報聲瞬間響徹整棟建築！','🛡️ 隊員壓制保全、強行切開金庫，時間正在快速流逝。'],
      clever:['🧠 隊員入侵監控系統，攝影機畫面被替換成預先錄製的影像。','🔐 偽造授權碼通過驗證，金庫大門正在安靜地開啟。']
    };
    const escapeScene={car:`🚗 金幣裝上 **${vehicleName}**，全隊衝向預定道路。`,sewer:`🕳️ 全隊鑽入下水道，**${vehicleName}** 已在出口等待接應。`,helicopter:`🚁 全隊撤向屋頂，**${vehicleName}** 負責最後一段接應。`}[heist.plan];
    const approachEmbed=new EmbedBuilder().setColor(0xE53935).setTitle(isMuseumTarget?'🏛️ 中央美術館行動開始':'🏦 搶銀行行動開始').setDescription(`**地圖｜${map.name}**\n${map.scene}\n\n**第一幕｜${isMuseumTarget?'潛入美術館':'滲透銀行'}**\n${schemeScenes[heist.scheme][0]}\n\n行動進度：▰▱▱▱`);
    const approachScene=isMuseumTarget&&heist.scheme==='clever'
      ? 'museum_clever'
      : (heist.scheme==='deception'?'deception_uniform':'approach');
    await i.update({...heistStagePayload(approachEmbed,approachScene),components:[]});
    await sleep(2200);
    const assaultEmbed=new EmbedBuilder().setColor(0xF5B942).setTitle(isMuseumTarget?'🖼️ 搬運館藏中…':'🔓 金庫突破中…').setDescription(`**第二幕｜取得戰利品**\n${schemeScenes[heist.scheme][1]}\n\n**${vault.name}**\n${vault.description}\n${heistVaultRewardLabel(vault)}\n戰利品策略：**${heist.lootChoice==='push'?'加碼搜刮':'見好就收'}**${heist.lootChoice==='push'?`（收益 +${Math.round((HEIST_PUSH_LOOT_MULTIPLIER-1)*100)}%，成功率 -${HEIST_PUSH_CHANCE_PENALTY}%）`:''}\n\n行動進度：▰▰▱▱`);
    await i.editReply(heistStagePayload(assaultEmbed,vault.scene));
    await sleep(2200);
    let escapeImage=heist.plan==='sewer'?'sewer':heist.plan==='helicopter'?'helicopter':'chase';
    const escapeEmbed=new EmbedBuilder().setColor(0x5865F2).setTitle('🚨 警方開始追捕！').setDescription(`**第三幕｜警匪交鋒**\n警方投入 **${heist.police.size}/8** 人，其中 **${combat.confrontingPolice} 人**選擇正面對抗、**${combat.reinforcingPolice} 人**呼叫增援。\n警方戰術：**${heistPoliceTacticSummary(heist)}**\n警方載具：**${heistPoliceVehicleSummary(heist)}**\n戰術壓制：**-${combat.tacticalPressure}%**｜載具壓制：**-${combat.policeVehiclePressure}%**｜武器壓制：**-${combat.policeWeaponPressure}%**\n劫匪戰術耗材：**${heistTacticalSummary(heist)}**\n警員架起防線持槍壓制，增援警車與警用航空隊從各路線包圍歹徒，雙方槍枝與裝備開始影響戰局。\n\n**逃跑計畫**\n${escapeScene}\n載具增益：**+${effectiveVehicleBonus}%**\n藏身處增益：**+${effectiveHideoutBonus}%**\n煙霧彈撤離加成：**+${combat.escapeChanceBonus}%**\n${heistHeatSummary(heist.heatLevel||0)}\n戰利品策略：**${heist.lootChoice==='push'?'加碼搜刮（-6%）':'見好就收'}**\n\n行動進度：▰▰▰▱\n成功判定中……`);
    await i.editReply(heistStagePayload(escapeEmbed,escapeImage));
    await sleep(2400);
    const escapeEvent=rollEscapeEvent('heist');
    const finalChance=Math.min(successRateCap,Math.max(1,chance+escapeEvent.modifier));
    const escapeEventScene=escapeEvent.scene||escapeImage;
    await i.editReply(heistStagePayload(new EmbedBuilder().setColor(escapeEvent.forceFail?0xD94A4A:0xF5B942).setTitle(escapeEvent.title).setDescription(`${escapeEvent.text}\n\n事件影響：${escapeEvent.forceFail?'**遭警犬撲倒，逃脫直接失敗**':`${escapeEvent.modifier>=0?'+':''}${escapeEvent.modifier}%`}\n最終逃脫率：**${finalChance}%**\n\n行動進度：▰▰▰▰`),escapeEventScene));
    await sleep(2400);
    activeHeists.delete(token);
    if(policeReinforcements||escapeEvent.forceFail||Math.random()*100>=finalChance) {
      if(escapeEvent.forceFail) {
        for(const memberId of heist.members) incrementAchievementProgress(i.guildId,memberId,'pomeranianVictim');
      }
      escapeImage=escapeEvent.scene||(escapeEvent.forceFail?'arrested':heistFailureScene(heist.plan));
      const jailDurationMs=Math.max(3*60_000,(heistBanks[heist.bankId].jailMinutes||5)*60_000-hideoutJailReductionMs(heist.guildId,heist.leaderId));
      const releaseAt=Date.now()+jailDurationMs;
      const jailMinutes=Math.floor(jailDurationMs/60_000),jailSeconds=Math.floor((jailDurationMs%60_000)/1000);
      const jailDurationText=`${jailMinutes} 分鐘${jailSeconds?` ${jailSeconds} 秒`:''}`;
      const jailedRobbers=heist.members.filter(memberId=>!heist.informants.has(memberId));
      for(const memberId of jailedRobbers) {
        db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(i.guildId,memberId,releaseAt,'團隊搶銀行失敗');
        db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(i.guildId,memberId);
        db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(i.guildId,memberId);
      }
      const heatResults=heist.members.map(memberId=>({memberId,result:recordHeistHeat(i.guildId,memberId,'failed',heist.lootChoice)}));
      const campaignResults=heist.members.map(memberId=>({memberId,result:recordHeistCampaign(i.guildId,memberId,'team','failed')}));
      const failedBank=heistBanks[heist.bankId];
      const hot=heistIsHot(heist.bankId);
      const policePool=failedBank.sundayOnly
        ? Math.floor(heistBasePool(i.guildId,heist.bankId)*TEAM_HEIST_POLICE_POOL_RATE)
        : Math.floor(failedBank.reward*(hot?2:1)*vault.rewardMultiplier*TEAM_HEIST_POLICE_POOL_RATE);
      const policeShare=heist.police.size?TEAM_HEIST_POLICE_BASE_REWARD+Math.floor(policePool/heist.police.size):0;
      const policePayouts=[...heist.police].map(policeId=>{const before=balance(i.guildId,policeId),after=changeBalance(i.guildId,policeId,policeShare,'job',policeId,'阻止團隊搶銀行');return `<@${policeId}>：${fmt(after-before)}`;});
      const informantPayouts=[...heist.informants].map(informantId=>{
        const before=balance(i.guildId,informantId);
        const after=changeBalance(i.guildId,informantId,TEAM_HEIST_INFORMANT_REWARD,'job',informantId,'警方線人秘密獎金');
        return after-before;
      });
      const informantTotal=informantPayouts.reduce((sum,amount)=>sum+amount,0);
      const arrestText=jailedRobbers.length
        ? `非線人劫匪被關進迷子的小黑屋 **${jailDurationText}**；警方線人受保護，**不會入獄**。`
        : '所有劫匪皆為警方線人，受到警方保護，**無人入獄**。';
      const informantText=heist.informants.size
        ? `共有 **${heist.informants.size} 名**秘密線人提供情報；每人獲得警方獎勵 **${fmt(TEAM_HEIST_INFORMANT_REWARD)}**，合計 **${fmt(informantTotal)}** 已入帳（身分保密）。`
        : '本次沒有線人。';
      const payload={...heistStagePayload(new EmbedBuilder().setColor(0xD94A4A).setTitle('🚔 警方成功阻止搶劫！').setDescription(`${policeReinforcements?'🚨 反擊驚動特勤隊，大批警力從四面包圍！':escapeEvent.forceFail?`${POLICE_DOG_TEXT}\n猛博美死死咬住隊員的褲管並將人撲倒，整隊當場被逮捕。`:'警方掌握線報並封鎖所有出口，隊伍在最後關頭遭到包圍。'}\n${arrestText}\n\n金庫：${vault.name}（${heistVaultRewardLabel(vault)}）\n地圖：${map.name}\n逃跑載具：${vehicleName}（有效加成 +${effectiveVehicleBonus}%）\n警方人數：${heist.police.size}/8\n警方戰術：${heistPoliceTacticSummary(heist)}\n警方載具：${heistPoliceVehicleSummary(heist)}（壓制 -${combat.policeVehiclePressure}%）\n警方總壓力：-${combat.policePressure}%\n線人情報：${informantText}\n警方應對：${heist.policeStrategy==='counter'?'反擊警察':'專心逃跑'}\n逃脫事件：${escapeEvent.title}\n最終成功率：${finalChance}%\n劫匪體力消耗：${heist.robberStaminaCost}｜警察體力消耗：10\n警方獎勵：每人保底 ${fmt(TEAM_HEIST_POLICE_BASE_REWARD)}，另平分目標獎池 ${(TEAM_HEIST_POLICE_POOL_RATE*100).toFixed(0)}%\n準備費銷毀：${fmt(heist.prepFeeTotal)}｜彈藥消耗：${heist.ammoConsumed} 箱${policePayouts.length?`\n\n**警方實際入帳**\n${policePayouts.join('\n')}`:''}`),escapeImage),components:[]};
      payload.embeds[0].setDescription(payload.embeds[0].data.description+'\n\n**週行動委託**\n'+heistCampaignTeamText(campaignResults));
      payload.embeds[0].setDescription(payload.embeds[0].data.description+'\n\n**戰利品策略**\n'+(heist.lootChoice==='push'?'加碼搜刮｜額外風險已承擔':'見好就收｜穩妥撤離')+'\n\n**搶劫熱度**\n'+heistHeatTeamText(heatResults));
      if(jailedRobbers.length) {
        payload.embeds[0].setDescription(payload.embeds[0].data.description+jailExitPromptText(releaseAt,{plural:true}));
        payload.components=jailExitRows(releaseAt);
      }
      return publishLatestHeistResult(i,payload);
    }
    escapeImage='success';
    const successBank=heistBanks[heist.bankId];
    const hot=heistIsHot(heist.bankId);
    const deedReward=successBank.sundayOnly?(vault.fixedReward||0):0;
    const hideoutLootBonus=hideoutLootMultiplier(heist.guildId,heist.leaderId);
    const heatLootMultiplier=heistHeatLootMultiplier(heist.heatLevel||0),riskLootMultiplier=heist.lootChoice==='push'?HEIST_PUSH_LOOT_MULTIPLIER:1;
    const lootTotal=deedReward||Math.floor((successBank.sundayOnly
      ? casinoVaultBalance(i.guildId)*CASINO_VAULT_LOOT_RATE
      : successBank.reward*(hot?2:1)*schemeMultiplier*map.rewardMultiplier*vault.rewardMultiplier)*hideoutLootBonus*heatLootMultiplier*riskLootMultiplier);
    const total=deedReward||teamHeistTotalPayout(lootTotal,heist.members.length);
    if(successBank.sundayOnly&&!deedReward) {
      if(lootTotal<=0) throw new Error('賭場中央寶庫已經被搬空');
      changeCasinoVault(i.guildId,-lootTotal,'heist_payout',heist.leaderId,'週日賭場寶庫搶劫成功');
    }
    const baseShare=Math.floor(total/heist.members.length),remainder=total%heist.members.length;
    const payouts=heist.members.map((memberId,index)=>{
      const amount=baseShare+(index<remainder?1:0),before=balance(i.guildId,memberId);
      const after=changeBalance(i.guildId,memberId,amount,deedReward?'hao_xinyi_deed':successBank.sundayOnly?'casino_vault_heist':'job',memberId,deedReward?'HAO 信義區地契變現均分':successBank.sundayOnly?'賭場中央寶庫搶劫收益':'團隊搶銀行收益');
      return `<@${memberId}>：${fmt(after-before)}`;
    });
    const wantedResults=heist.members.map((memberId,index)=>{
      const reward=baseShare+(index<remainder?1:0);
      return {memberId,...registerWantedHeist(i.guildId,memberId,reward,WANTED_SCORE_PER_TEAM_HEIST,'團隊搶銀行成功')};
    });
    const wantedSummary=wantedResults.map(result=>`<@${result.memberId}> ${result.wantedScore}/${WANTED_MAX_SCORE}｜${fmt(result.bountyAmount)}`).join('\n');
    const campaignResults=heist.members.map(memberId=>({memberId,result:recordHeistCampaign(i.guildId,memberId,'team','success')}));
    const heatResults=heist.members.map(memberId=>({memberId,result:recordHeistHeat(i.guildId,memberId,'success',heist.lootChoice)}));
    if(finalChance<=25) {
      for(const memberId of heist.members) incrementAchievementProgress(i.guildId,memberId,'perfectHeists');
    }
    const announced=await announceHeistSuccess(i.guildId,new EmbedBuilder().setColor(0x35C46A).setTitle('🚨 團隊搶劫成功公告').setDescription(`**${heist.teamName}**（${heist.members.length} 人）成功突破警方封鎖，從 **${heistBanks[heist.bankId].name}** 帶走金幣！`).addFields(
      {name:'🗺️ 行動地圖',value:map.name,inline:true},
      {name:'🔐 金庫內容',value:`${vault.name}（${heistVaultRewardLabel(vault)}）`,inline:true},
      {name:'💰 搶劫總收益',value:fmt(total),inline:true},
      {name:deedReward?'📜 地契結算方式':'🤝 每人團隊獎勵',value:deedReward?`${fmt(deedReward)} 由 ${heist.members.length} 人均分`:fmt(teamHeistRewardPerMember(heist.members.length)),inline:true},
      {name:'🎯 最終成功率',value:`${finalChance}%`,inline:true},
      {name:'🚘 逃跑載具',value:`${vehicleName}（+${vehicleBonus}%）`,inline:true},
      {name:'🐦 同行寵物加成',value:`+${petHeistBonus.toFixed(1)}%`,inline:true},
      {name:'🏚️ 隊長藏身處',value:`成功率 +${hideoutBonus}%｜戰利品 +${((hideoutLootBonus-1)*100).toFixed(0)}%`,inline:true},
      {name:'💼 戰利品策略',value:heist.lootChoice==='push'?`加碼搜刮｜+${Math.round((HEIST_PUSH_LOOT_MULTIPLIER-1)*100)}% 收益`:'見好就收',inline:true},
      {name:'🔥 搶劫熱度',value:`${heist.heatLevel||0}/${HEIST_HEAT_MAX}｜普通戰利品 +${((heist.heatLevel||0)*HEIST_HEAT_LOOT_BONUS*100).toFixed(0)}%`,inline:true},
      {name:'👥 搶匪名單',value:heist.members.map(memberId=>`<@${memberId}>`).join('、').slice(0,1024)},
      {name:'🚓 警方通緝',value:`全員通緝值已增加；懸賞獵人可使用 /賞金獵人 追捕。\n${wantedSummary}`.slice(0,1024)},
      {name:'💨 逃脫事件',value:`${escapeEvent.title}\n${escapeEvent.text}`.slice(0,1024)}
    ));
    const payload={...heistStagePayload(new EmbedBuilder().setColor(0x35C46A).setTitle(deedReward?'📜 HAO 信義區地契得手！':isMuseumTarget?'🏛️ 中央美術館搶劫成功！':'💰 團隊搶銀行成功！').setDescription(`隊伍成功突破警方封鎖，載滿戰利品返回藏身處！\n\n逃脫事件：**${escapeEvent.title}**\n${escapeEvent.text}\n\n目標：**${heistBanks[heist.bankId].name}**${hot?'\n🔥 今日大量入金獎池加倍！':''}\n${isMuseumTarget?'戰利品':'金庫'}：**${vault.name}**｜${heistVaultRewardLabel(vault)}\n地圖：**${map.name}**${deedReward?'（地契固定結算，不套用地圖倍率）':`｜收益 ×${map.rewardMultiplier}`}\n戰術耗材：**${heistTacticalSummary(heist)}**\n逃跑載具：**${vehicleName}**｜有效成功率 +${effectiveVehicleBonus}%\n藏身處：**有效成功率 +${effectiveHideoutBonus}%｜戰利品 +${deedReward?0:((hideoutLootBonus-1)*100).toFixed(0)}%**\n警方戰術：**${heistPoliceTacticSummary(heist)}**\n警方載具：**${heistPoliceVehicleSummary(heist)}**｜載具壓制 -${combat.policeVehiclePressure}%｜總壓力 -${combat.policePressure}%\n${deedReward?'方案倍率：不套用於地契固定結算':`方案收益倍率：×${schemeMultiplier}`}\n警方人數：${heist.police.size}/8\n${deedReward?'地契變現總額':isMuseumTarget?'館藏戰利品':'銀行戰利品'}：**${fmt(lootTotal)}**\n${deedReward?`均分人數：**${heist.members.length} 人**`:`每人團隊獎勵：**${fmt(teamHeistRewardPerMember(heist.members.length))}**`}\n總收益：**${fmt(total)}**\n最終成功率：${finalChance}%\n準備費銷毀：${fmt(heist.prepFeeTotal)}｜彈藥消耗：${heist.ammoConsumed} 箱\n\n🚨 **警方通緝已建立**：全體搶匪的通緝值與警方懸賞已上升。其他玩家可使用 \`/賞金獵人 通緝榜\` 接取追捕。\n\n**成員實際入帳**\n${payouts.join('\n')}${announced?'':'\n\n⚠️ 搶劫公告未送達，請管理員重新設定公告頻道並檢查權限。'}`),escapeImage),components:[]};
    payload.embeds[0].setDescription(payload.embeds[0].data.description+'\n\n**週行動委託**\n'+heistCampaignTeamText(campaignResults));
    payload.embeds[0].setDescription(payload.embeds[0].data.description+'\n\n**戰利品策略**\n'+(heist.lootChoice==='push'?`加碼搜刮｜收益 ×${riskLootMultiplier}`:'見好就收｜無額外風險')+'\n\n**搶劫熱度**\n'+heistHeatTeamText(heatResults));
    const result=await publishLatestHeistResult(i,payload);
    await maybeLaunchHideoutRaid(i.channel,heist);
    return result;
  }
  if(i.isButton() && i.customId.startsWith('jail_training:') && i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有正在服刑的玩家可以做這個決定。',ephemeral:true});
    const remaining=jailRemaining(i.guildId,ownerId);
    if(!remaining) return i.reply({content:'⚠️ 你已經不在小黑屋。',ephemeral:true});
    const used=db.prepare('SELECT used FROM jail_training WHERE guild_id=? AND user_id=?').get(i.guildId,ownerId)?.used||0;
    if(used) return i.reply({content:'⚠️ 這次服刑已經使用過調教減刑。',ephemeral:true});
    if(stamina(i.guildId,ownerId)<20) return i.reply({content:'⚠️ 需要 20 點體力。',ephemeral:true});
    consumeStamina(i.guildId,ownerId,20);
    const newRemaining=Math.ceil(remaining/2), releaseAt=Date.now()+newRemaining;
    db.prepare('UPDATE jail SET release_at=? WHERE guild_id=? AND user_id=?').run(releaseAt,i.guildId,ownerId);
    db.prepare('INSERT INTO jail_training(guild_id,user_id,used) VALUES(?,?,1) ON CONFLICT(guild_id,user_id) DO UPDATE SET used=1').run(i.guildId,ownerId);
    const disabled=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(i.customId).setLabel('已接受迷子調教').setStyle(ButtonStyle.Secondary).setDisabled(true));
    return i.update({embeds:[new EmbedBuilder().setColor(0x9C27B0).setTitle('⏳ 減刑成功').setDescription(`你消耗 **20 體力**接受了迷子的調教。\n剩餘刑期減半為 **${jailText(newRemaining)}**。`)],components:[disabled]});
  }
  if(i.isButton() && i.customId.startsWith('jail_full_training:') && i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有正在服刑的玩家可以做這個決定。',ephemeral:true});
    const remaining=jailRemaining(i.guildId,ownerId);
    if(!remaining) return i.reply({content:'⚠️ 你已經不在小黑屋。',ephemeral:true});
    const currentStamina=stamina(i.guildId,ownerId);
    if(currentStamina<=0) return i.reply({content:'⚠️ 你目前沒有任何體力可供迷子調教，至少需要 1 點體力。',ephemeral:true});
    db.prepare('UPDATE player_stats SET stamina=0 WHERE guild_id=? AND user_id=?').run(i.guildId,ownerId);
    releaseFromJail(i.guildId,ownerId);
    const disabled=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(i.customId).setLabel('已完成迷子的肉體調教').setStyle(ButtonStyle.Secondary).setDisabled(true));
    return i.update({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('🔓 肉體調教完成｜立即出獄').setDescription(`你接受了迷子的完整肉體調教，消耗目前全部 **${currentStamina} 點體力**。\n\n迷子滿意地打開牢門，你的剩餘刑期已全部抵銷。\n目前體力：**0/${staminaMax(i.guildId,ownerId)}**`)],components:[disabled]});
  }
  if(i.isButton() && i.customId.startsWith('duel_weapon:') && i.guildId) {
    const [,token,weapon]=i.customId.split(':'), challenge=duelChallenges.get(token);
    if(!challenge) return i.reply({content:'⚠️ 這個武器選擇已經失效。',ephemeral:true});
    if(i.user.id!==challenge.challengerId) return i.reply({content:'⚠️ 只有發起決鬥的玩家可以選擇武器。',ephemeral:true});
    challenge.weapon=weapon;
    const row=new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`duel_accept:${token}`).setLabel('接受決鬥').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`duel_decline:${token}`).setLabel('拒絕').setStyle(ButtonStyle.Secondary)
    );
    return i.update({content:`<@${challenge.opponentId}>`,embeds:[new EmbedBuilder().setColor(0xE53935).setTitle('⚔️ 收到 PvP 決鬥邀請').setDescription(`<@${challenge.challengerId}> 選擇了 **${weapon==='shotgun'?'霰彈槍':'左輪手槍'}輪盤決鬥**！\n雙方下注：${fmt(challenge.bet)}\n體力消耗：10\n\n請決定是否接受。\n*純屬虛構卡通遊戲，請勿模仿。*`)],components:[row],attachments:[]});
  }
  if(i.isButton() && (i.customId.startsWith('duel_accept:')||i.customId.startsWith('duel_decline:')) && i.guildId) {
    const [action,token]=i.customId.split(':'), challenge=duelChallenges.get(token);
    if(!challenge) return i.reply({content:'⚠️ 這個決鬥邀請已經失效。',ephemeral:true});
    if(i.user.id!==challenge.opponentId) return i.reply({content:'⚠️ 只有被指定的對手可以回應。',ephemeral:true});
    duelChallenges.delete(token);
    if(action==='duel_decline') return i.update({embeds:[new EmbedBuilder().setColor(0x777777).setTitle('🏳️ 決鬥已拒絕').setDescription(`<@${challenge.opponentId}> 拒絕了 <@${challenge.challengerId}> 的決鬥。`)],components:[]});
    for(const playerId of [challenge.challengerId,challenge.opponentId]) {
      if(jailRemaining(i.guildId,playerId)) return i.update({content:`⚠️ <@${playerId}> 正在迷子的小黑屋，無法決鬥。`,embeds:[],components:[]});
      if(hospitalRemaining(i.guildId,playerId)) return i.update({content:`⚠️ <@${playerId}> 正被困在醫院，無法決鬥。`,embeds:[],components:[]});
      if(balance(i.guildId,playerId)<challenge.bet) return i.update({content:`⚠️ <@${playerId}> 的金幣不足，決鬥取消。`,embeds:[],components:[]});
      if(stamina(i.guildId,playerId)<10) return i.update({content:`⚠️ <@${playerId}> 的體力不足，決鬥取消。`,embeds:[],components:[]});
    }
    changeBalance(i.guildId,challenge.challengerId,-challenge.bet,'duel_bet',challenge.challengerId,'PvP 決鬥下注');
    changeBalance(i.guildId,challenge.opponentId,-challenge.bet,'duel_bet',challenge.opponentId,'PvP 決鬥下注');
    consumeStamina(i.guildId,challenge.challengerId,10); consumeStamina(i.guildId,challenge.opponentId,10);
    const chambers=Array(6).fill(false), liveCount=challenge.weapon==='shotgun'?2:1;
    for(let n=0;n<liveCount;n++) chambers[n]=true;
    for(let x=chambers.length-1;x>0;x--){const y=Math.floor(Math.random()*(x+1));[chambers[x],chambers[y]]=[chambers[y],chambers[x]];}
    const duel={...challenge,chambers,shot:0,turnId:Math.random()<0.5?challenge.challengerId:challenge.opponentId};
    activeDuels.set(token,duel);
    return i.update({embeds:[new EmbedBuilder().setColor(0xE53935).setTitle('🎯 PvP 輪盤決鬥開始').setDescription(`模式：**${duel.weapon==='shotgun'?'霰彈槍｜2 發危險彈':'左輪手槍｜1 發危險彈'}**\n獎池：**${fmt(duel.bet*2)}**\n\n輪到 <@${duel.turnId}>。\n*純屬虛構卡通遊戲，請勿模仿。*`)],components:[duelTurnRow(token)]});
  }
  if(i.isButton() && i.customId.startsWith('duel_fire:') && i.guildId) {
    const token=i.customId.split(':')[1], duel=activeDuels.get(token);
    if(!duel) return i.reply({content:'⚠️ 這場決鬥已經結束。',ephemeral:true});
    if(i.user.id!==duel.turnId) return i.reply({content:'⚠️ 還沒輪到你。',ephemeral:true});
    const dangerous=duel.chambers[duel.shot++];
    const otherId=duel.turnId===duel.challengerId?duel.opponentId:duel.challengerId;
    if(dangerous) {
      activeDuels.delete(token);
      const settlement=creditPvpPrize(i.guildId,otherId,duel.bet,duel.bet*2,'payout',otherId,'PvP 決鬥獲勝');
      const rakeText=settlement.rake?`\n🏦 高額賭局抽成 ${Math.round(settlement.rakeRate*100)}%：**${fmt(settlement.rake)}**`:'';
      return i.update({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('💥 決鬥結束！').setDescription(`<@${duel.turnId}> 抽中危險彈，卡通角色倒下了！\n🏆 <@${otherId}> 獲勝，實際獲得 **${fmt(settlement.credited)}**。${rakeText}\n\n*純屬虛構遊戲效果。*`)],components:[duelTurnRow(token,true)]});
    }
    duel.turnId=otherId;
    return i.update({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('💨 安全！').setDescription(`<@${i.user.id}> 抽到安全彈。\n剩餘格數：**${duel.chambers.length-duel.shot}**\n\n輪到 <@${duel.turnId}>。`)],components:[duelTurnRow(token)]});
  }
  if(i.isButton() && i.customId.startsWith('scratch:') && i.guildId) {
    const [,token,indexText]=i.customId.split(':'), ticket=scratchTickets.get(token), index=Number(indexText);
    if(!ticket) return i.reply({content:'⚠️ 這張刮刮樂已經失效。',ephemeral:true});
    if(i.user.id!==ticket.userId) return i.reply({content:'⚠️ 只有購買這張刮刮樂的玩家可以刮開。',ephemeral:true});
    if(ticket.revealed.has(index)) return i.reply({content:'這一格已經刮開了。',ephemeral:true});
    ticket.revealed.add(index);
    if(ticket.revealed.size<3) {
      return i.update({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('🪙 刮刮樂｜手動刮獎').setDescription(`已刮開 **${ticket.revealed.size}/3** 格，繼續選擇下一格！`)],components:[scratchRow(token,ticket)]});
    }
    scratchTickets.delete(token);
    const settlement=settleGamePayout(i.guildId,i.user.id,ticket.bet,ticket.payout,'刮刮樂',{allIn:ticket.allIn});
    const won=ticket.payout>ticket.bet, reaction=dealerReaction(won);
    const result=ticket.payout?`🎉 中獎！獲得 ${fmt(settlement.credited)}`:`沒有中獎，損失 ${fmt(ticket.bet)}`;
    const dogEvent=settlement.dog?'\n\n🐕 **博美犬叼著你贏來的金幣跑了！本局收益歸 0。**':'';
    const embed=new EmbedBuilder().setColor(won?0x35C46A:0xD94A4A).setTitle('🪙 刮刮樂｜開獎結果').setDescription(`三格全部刮開：**${ticket.icons.join('　')}**\n${result}${titleLuckNotice(settlement)}\n\n**${reaction.quote}**${dogEvent}\n金庫：${fmt(balance(i.guildId,i.user.id))}`).setImage(`attachment://${reaction.name}`);
    const rows=[scratchRow(token,ticket,true),...(settlement.dog?[dogChaseRow(i.user.id,settlement.stolen)]:[])];
    return i.update({embeds:[embed],components:rows,files:[new AttachmentBuilder(reaction.path,{name:reaction.name})]});
  }
  if(i.isButton() && i.customId.startsWith('bingo:')) {
    return i.reply({content:'這是賓果開獎顯示格：綠色代表已開出，灰色代表未開出。',ephemeral:true});
  }
  if(i.isButton() && i.customId.startsWith('dog_chase:') && i.guildId) {
    const token=i.customId.split(':')[1], chase=dogChases.get(token);
    if(!chase || chase.used) return i.reply({content:'⚠️ 這次追趕機會已經失效。',ephemeral:true});
    if(i.user.id!==chase.userId) return i.reply({content:'⚠️ 只有這一局的玩家可以追博美犬。',ephemeral:true});
    chase.used=true;
    const disabled=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(i.customId).setLabel('已追趕博美犬').setEmoji('🐕').setStyle(ButtonStyle.Secondary).setDisabled(true));
    await i.update({components:[disabled]});
    const g=i.guildId,u=i.user.id;
    if(Math.random()<0.50) {
      const before=balance(g,u), after=changeBalance(g,u,chase.stolen,'payout',u,'追上博美犬拿回金幣');
      return i.followUp({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('🏃 追趕成功！').setDescription(`你成功追上博美犬，拿回 **${fmt(after-before)}**！\n金庫：${fmt(after)}`)]});
    }
    const medicalFee=Math.min(200,balance(g,u));
    if(medicalFee) changeBalance(g,u,-medicalFee,'medical',u,'追博美犬被咬傷醫療費｜金幣直接銷毀');
    const hospitalEvent=applyHospitalRandomEvent(g,u);
    const embed=new EmbedBuilder().setColor(0xD94A4A).setTitle('🏥 追趕失敗！').setDescription(`博美犬回頭咬了你一口，你被送進醫院。\n支付醫療費：**${fmt(medicalFee)}**${hospitalEvent.text}\n\n金庫：${fmt(balance(g,u))}`);
    if(hospitalEvent.image) {
      embed.setImage(`attachment://${hospitalEvent.image.name}`);
      return i.followUp({embeds:[embed],files:[new AttachmentBuilder(hospitalEvent.image.path,{name:hospitalEvent.image.name})]});
    }
    return i.followUp({embeds:[embed]});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('pet_shop_select:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟寵物店的玩家可以操作。',ephemeral:true});
    const [kind,id]=i.values[0].split(':'),product=kind==='pet'?petCatalog[id]:petItemCatalog[id];
    if(!product) return i.reply({content:'⚠️ 找不到這項商品。',ephemeral:true});
    const embed=new EmbedBuilder().setColor(0xE8A2C8).setTitle(`${product.emoji} ${product.name}`).setDescription(kind==='pet'
      ? `${product.rarity?`稀有度：**🌟 ${product.rarity}**\n`:''}領養價格：**${fmt(product.price)}**\n特殊功能：**${product.bonusText}**${product.hungerMultiplier>1?`\n食量：**一般鳥類的 ${product.hungerMultiplier} 倍**（每日心情 -${Math.round(10*product.hungerMultiplier)}）`:''}\n\n${product.description}\n\n心情達 20 以上且設為同行夥伴時，特殊功能才會啟用。`
      : `商品價格：**${fmt(product.price)}**\n${product.permanent?`資產效果：**${petItemEffectLabel(product)}**\n購買限制：**每位玩家限購一座・自動生效**`:`使用效果：**${petItemEffectLabel(product)}**`}${petItemTargetLabel(product)?`\n適用對象：**${petItemTargetLabel(product)}**`:''}\n\n${product.description}`);
    const buyRow=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`pet_shop_buy:${ownerId}:${kind}:${id}`).setLabel(kind==='pet'?'確認領養':product.permanent?'確認購買資產':'選擇購買數量').setEmoji(kind==='pet'?'🐾':'🛒').setStyle(ButtonStyle.Success));
    if(kind==='pet') return i.update({...petMediaPayload(embed,id),components:[...petShopSelectRows(ownerId,i.values[0]),buyRow],attachments:[]});
    return i.update({...petItemMediaPayload(embed,id),components:[...petShopSelectRows(ownerId,i.values[0]),buyRow],attachments:[]});
  }
  if(i.isButton()&&i.customId.startsWith('pet_shop_buy:')&&i.guildId) {
    const [,ownerId,kind,id]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟寵物店的玩家可以購買。',ephemeral:true});
    if(kind==='item') {
      const product=petItemCatalog[id];
      if(!product) return i.reply({content:'⚠️ 找不到這項商品。',ephemeral:true});
      if(product.permanent) {
        try {
          const result=buyPetShopProduct(i.guildId,i.user.id,'item',id,1);
          return i.update({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('✅ 永久寵物資產購入完成').setDescription(`你已購買 **${product.emoji} ${product.name}**。\n資產會自動替鳥類寵物提供：**${petItemEffectLabel(product)}**\n\n金庫：**${fmt(result.balance)}**`)],components:petShopSelectRows(ownerId),attachments:[]});
        } catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
      }
      const quantityInput=new TextInputBuilder().setCustomId('quantity').setLabel(`購買數量（單價 ${fmt(product.price)}）`).setPlaceholder('請輸入 1～99').setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(2).setRequired(true);
      return i.showModal(new ModalBuilder().setCustomId(`pet_shop_quantity:${ownerId}:${id}`).setTitle(`購買 ${product.name}`).addComponents(new ActionRowBuilder().addComponents(quantityInput)));
    }
    try {
      const result=buyPetShopProduct(i.guildId,i.user.id,kind,id),product=result.product;
      const text=`你已領養 **${product.emoji} ${product.name}**！使用 **/寵物 我的** 查看與照顧。`;
      return i.update({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('✅ 寵物店交易完成').setDescription(`${text}\n\n金庫：**${fmt(result.balance)}**`)],components:petShopSelectRows(ownerId),attachments:[]});
    } catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
  }
  if(i.isModalSubmit()&&i.customId.startsWith('pet_shop_quantity:')&&i.guildId) {
    const [,ownerId,id]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟寵物店的玩家可以購買。',ephemeral:true});
    const quantity=Number(i.fields.getTextInputValue('quantity').trim());
    try {
      const result=buyPetShopProduct(i.guildId,i.user.id,'item',id,quantity),product=result.product;
      return i.update({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('✅ 寵物店交易完成').setDescription(`你已購買 **${product.emoji} ${product.name} ×${result.quantity}**。\n總價：**${fmt(result.total)}**\n\n金庫：**${fmt(result.balance)}**`)],components:petShopSelectRows(ownerId),attachments:[]});
    } catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('pet_companion:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1],petId=i.values[0];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有寵物主人可以切換同行夥伴。',ephemeral:true});
    if(!db.prepare('SELECT 1 FROM player_pets WHERE guild_id=? AND user_id=? AND pet_id=?').get(i.guildId,ownerId,petId)) return i.reply({content:'⚠️ 你沒有這隻寵物。',ephemeral:true});
    db.prepare('INSERT INTO pet_profiles(guild_id,user_id,active_pet_id) VALUES(?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET active_pet_id=excluded.active_pet_id,updated_at=CURRENT_TIMESTAMP').run(i.guildId,ownerId,petId);
    return i.update({...petProfilePayload(i.guildId,ownerId),components:petProfileComponents(i.guildId,ownerId),attachments:[]});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('pet_care:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有寵物主人可以使用用品。',ephemeral:true});
    try { usePetItem(i.guildId,ownerId,i.values[0]); return i.update({...petProfilePayload(i.guildId,ownerId),components:petProfileComponents(i.guildId,ownerId),attachments:[]}); }
    catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
  }
  if(i.isButton()&&i.customId.startsWith('pet_rename:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1],active=activePet(i.guildId,ownerId);
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有寵物主人可以命名。',ephemeral:true});
    if(!active) return i.reply({content:'⚠️ 請先選擇同行寵物。',ephemeral:true});
    const input=new TextInputBuilder().setCustomId('nickname').setLabel('寵物的新名字').setPlaceholder('請輸入 1–16 個字').setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(16).setRequired(true);
    if(active.nickname) input.setValue(active.nickname);
    return i.showModal(new ModalBuilder().setCustomId(`pet_rename_modal:${ownerId}:${active.petId}`).setTitle('替寵物命名').addComponents(new ActionRowBuilder().addComponents(input)));
  }
  if(i.isModalSubmit()&&i.customId.startsWith('pet_rename_modal:')&&i.guildId) {
    const [,ownerId,petId]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有寵物主人可以命名。',ephemeral:true});
    const raw=i.fields.getTextInputValue('nickname').trim(),nickname=raw.replace(/@/g,'＠');
    if(!nickname||nickname.length>16) return i.reply({content:'⚠️ 名字必須為 1–16 個字。',ephemeral:true});
    const owned=db.prepare('SELECT 1 FROM player_pets WHERE guild_id=? AND user_id=? AND pet_id=?').get(i.guildId,ownerId,petId);
    if(!owned) return i.reply({content:'⚠️ 你沒有這隻寵物。',ephemeral:true});
    db.prepare('UPDATE player_pets SET nickname=? WHERE guild_id=? AND user_id=? AND pet_id=?').run(nickname,i.guildId,ownerId,petId);
    return i.update({...petProfilePayload(i.guildId,ownerId),components:petProfileComponents(i.guildId,ownerId),attachments:[]});
  }
  if(i.isButton()&&['transport_hub_home:','transport_hub_airline:','transport_hub_ground:','transport_hub_train_box:','transport_hub_coach_box:','transport_hub_shipping_box:'].some(prefix=>i.customId.startsWith(prefix))&&i.guildId) {
    const [kind,ownerId]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有事業擁有者可以操作這個交通事業面板。',ephemeral:true});
    if(kind==='transport_hub_airline') {
      return i.update({...airlineDashboardPayload(i.guildId,ownerId),components:airlineDashboardComponents(i.guildId,ownerId)});
    }
    if(kind==='transport_hub_ground') {
      return i.update({embeds:[transportGroundOverviewEmbed(i.guildId,ownerId)],components:transportGroundOverviewComponents(ownerId),attachments:[]});
    }
    if(kind==='transport_hub_train_box') {
      return i.update({...trainBlindBoxOverviewPayload(i.guildId,ownerId),attachments:[]});
    }
    if(kind==='transport_hub_coach_box') {
      return i.update({...coachBlindBoxOverviewPayload(i.guildId,ownerId),attachments:[]});
    }
    if(kind==='transport_hub_shipping_box') {
      return i.update({...shippingBlindBoxOverviewPayload(i.guildId,ownerId),attachments:[]});
    }
    return i.update({embeds:[transportHubEmbed(i.guildId,ownerId)],components:transportHubComponents(i.guildId,ownerId),attachments:[]});
  }
  if(i.isButton()&&i.customId.startsWith('transport_business:')&&i.guildId) {
    const [,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有事業擁有者可以操作這個交通事業面板。',ephemeral:true});
    try {
      return i.update({...transportBusinessDashboardPayload(i.guildId,ownerId,businessType),components:transportBusinessDashboardComponents(i.guildId,ownerId,businessType)});
    } catch(error) {
      return i.reply({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('train_blind_box_catalog:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟列車盲盒的玩家可以操作。',ephemeral:true});
    try {
      return i.update({...trainBlindBoxCatalogPayload(i.guildId,ownerId,i.values[0]),attachments:[]});
    } catch(error) {
      return i.reply({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('train_blind_box_open:')&&i.guildId) {
    const [,ownerId,quantityText]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟列車盲盒的玩家可以購買。',ephemeral:true});
    try {
      const result=openTrainBlindBoxes(i.guildId,ownerId,Number(quantityText));
      return i.update({...trainBlindBoxResultPayload(i.guildId,ownerId,result),attachments:[]});
    } catch(error) {
      return i.reply({content:`⚠️ 列車盲盒購買失敗：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('train_garage_upgrade:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有列車車庫擁有者可以擴充。',ephemeral:true});
    try {
      const result=buyTrainGarageSlot(i.guildId,ownerId);
      return i.update({...trainBlindBoxOverviewPayload(i.guildId,ownerId,`🏗️ **列車車庫擴充完成！**\n已支付：**${fmt(result.cost)}**｜目前容量：**${result.capacity}/${TRAIN_GARAGE_MAX_CAPACITY} 格**`),attachments:[]});
    } catch(error) {
      return i.reply({content:`⚠️ 車庫擴充失敗：${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('coach_blind_box_catalog:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟客運盲盒的玩家可以操作。',ephemeral:true});
    try { return i.update({...coachBlindBoxCatalogPayload(i.guildId,ownerId,i.values[0]),attachments:[]}); }
    catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
  }
  if(i.isButton()&&i.customId.startsWith('coach_blind_box_open:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟客運盲盒的玩家可以購買。',ephemeral:true});
    try {
      const result=openCoachBlindBox(i.guildId,ownerId);
      return i.update({...coachBlindBoxResultPayload(i.guildId,ownerId,result),attachments:[]});
    } catch(error) { return i.reply({content:`⚠️ 客運盲盒購買失敗：${error.message}`,ephemeral:true}); }
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('shipping_blind_box_catalog:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟船運盲盒的玩家可以操作。',ephemeral:true});
    try { return i.update({...shippingBlindBoxCatalogPayload(i.guildId,ownerId,i.values[0]),attachments:[]}); }
    catch(error) { return i.reply({content:`⚠️ ${error.message}`,ephemeral:true}); }
  }
  if(i.isButton()&&i.customId.startsWith('shipping_blind_box_open:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有開啟船運盲盒的玩家可以購買。',ephemeral:true});
    try {
      const result=openShippingBlindBox(i.guildId,ownerId);
      return i.update({...shippingBlindBoxResultPayload(i.guildId,ownerId,result),attachments:[]});
    } catch(error) { return i.reply({content:`⚠️ 船運盲盒購買失敗：${error.message}`,ephemeral:true}); }
  }
  if(i.isButton()&&i.customId.startsWith('enterprise_upgrade:')&&i.guildId) {
    const [,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有企業擁有者可以進行升級。',ephemeral:true});
    try {
      const result=upgradeEnterprise(i.guildId,ownerId,businessType);
      const notice=`🏢 **企業升級完成！**\n已支付：**${fmt(result.cost)}**｜目前等級：**Lv.${result.level}**｜營收加成：**+${Math.round((result.multiplier-1)*100)}%**\n目前金庫：**${fmt(result.next)}**`;
      if(businessType==='airline') return i.update({...airlineDashboardPayload(i.guildId,ownerId,notice),components:airlineDashboardComponents(i.guildId,ownerId)});
      return i.update({...transportBusinessDashboardPayload(i.guildId,ownerId,businessType,notice),components:transportBusinessDashboardComponents(i.guildId,ownerId,businessType)});
    } catch(error) {
      return i.reply({content:`⚠️ 企業升級失敗：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('airline_register:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有機場擁有者可以註冊航空公司。',ephemeral:true});
    if(airlineCompany(i.guildId,ownerId)) return i.reply({content:'⚠️ 你已經註冊過航空公司。',ephemeral:true});
    if(!ownedAirports(i.guildId,ownerId).length) return i.reply({content:'⚠️ 請先購買一座機場。',ephemeral:true});
    const input=new TextInputBuilder().setCustomId('company_name').setLabel(`航空公司名稱｜手續費 ${fmt(AIRLINE_REGISTRATION_FEE)}`).setPlaceholder('例如：澳門星空航空').setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(30).setRequired(true);
    return i.showModal(new ModalBuilder().setCustomId(`airline_register_modal:${ownerId}`).setTitle('🏢 註冊航空公司').addComponents(new ActionRowBuilder().addComponents(input)));
  }
  if(i.isModalSubmit()&&i.customId.startsWith('airline_register_modal:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有機場擁有者可以註冊航空公司。',ephemeral:true});
    try {
      const company=registerAirlineCompany(i.guildId,ownerId,i.fields.getTextInputValue('company_name'));
      return i.update({...airlineDashboardPayload(i.guildId,ownerId,`✅ **${company.company_name}** 註冊完成，已支付 **${fmt(AIRLINE_REGISTRATION_FEE)}** 手續費。請選擇機場、客機與航線。`),components:airlineDashboardComponents(i.guildId,ownerId)});
    } catch(error) {
      return i.reply({content:`⚠️ 註冊失敗：${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu()&&['airline_airport:','airline_aircraft:','airline_route:'].some(prefix=>i.customId.startsWith(prefix))&&i.guildId) {
    const [kind,ownerId]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有航空公司擁有者可以變更營運配置。',ephemeral:true});
    const columns={airline_airport:'airport_id',airline_aircraft:'aircraft_id',airline_route:'route_id'};
    try {
      updateAirlineSelection(i.guildId,ownerId,columns[kind],i.values[0]);
      return i.update({...airlineDashboardPayload(i.guildId,ownerId,'✅ 營運配置已更新；開始航線前不會扣款。'),components:airlineDashboardComponents(i.guildId,ownerId)});
    } catch(error) {
      return i.reply({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('transport_strike_pay:')&&i.guildId) {
    const [,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有公司行號擁有者可以處理員工罷工。',ephemeral:true});
    try {
      const resolved=resolveTransportStrike(i.guildId,ownerId,businessType);
      const result=businessType==='airline'
        ? startAirlineFlight(i.guildId,ownerId,{skipRandomEvent:true,resolvedEvent:resolved.event})
        : startTransportBusinessOperation(i.guildId,ownerId,businessType,{skipRandomEvent:true,resolvedEvent:resolved.event});
      if(result.requiresStrikeResolution) return i.update({embeds:[transportStrikeEmbed(i.guildId,ownerId,businessType,result.incident)],components:transportStrikeComponents(ownerId,businessType,result.incident)});
      const notice=`🤝 **員工罷工已協調完成！** 已支付 **${fmt(resolved.incident.resolution_fee||resolved.incident.resolutionFee)}** 協調費。\n\n${transportOperationStartedNotice(result,businessType)}`;
      return i.update({
        ...(businessType==='airline'?airlineDashboardPayload(i.guildId,ownerId,notice):transportBusinessDashboardPayload(i.guildId,ownerId,businessType,notice)),
        components:businessType==='airline'?airlineDashboardComponents(i.guildId,ownerId):transportBusinessDashboardComponents(i.guildId,ownerId,businessType)
      });
    } catch(error) {
      return i.reply({content:`⚠️ 無法處理員工罷工：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('airline_start:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有航空公司擁有者可以開啟航線。',ephemeral:true});
    try {
      const result=startAirlineFlight(i.guildId,ownerId);
      if(result.requiresStrikeResolution) return i.update({embeds:[transportStrikeEmbed(i.guildId,ownerId,'airline',result.incident)],components:transportStrikeComponents(ownerId,'airline',result.incident)});
      const notice=transportOperationStartedNotice(result,'airline');
      return i.update({...airlineDashboardPayload(i.guildId,ownerId,notice),components:airlineDashboardComponents(i.guildId,ownerId)});
    } catch(error) {
      return i.reply({content:`⚠️ 無法開啟航線：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('airline_buy_slot:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有航空公司擁有者可以購買機位。',ephemeral:true});
    try {
      const result=buyAdditionalAirlineSlot(i.guildId,ownerId);
      const notice=`➕ **額外機位購買完成！**\n已支付：**${fmt(result.cost)}**｜目前機位：**${result.slots}/${AIRLINE_MAX_FLIGHT_SLOTS}**\n目前金庫：**${fmt(result.next)}**`;
      return i.update({...airlineDashboardPayload(i.guildId,ownerId,notice),components:airlineDashboardComponents(i.guildId,ownerId)});
    } catch(error) {
      return i.reply({content:`⚠️ 無法購買機位：${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('airline_claim_select:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有航空公司擁有者可以領取營收。',ephemeral:true});
    try {
      const flightId=Number(i.values[0]);
      const result=claimAirlineRevenue(i.guildId,ownerId,flightId);
      const notice=`💰 **機位 #${result.flight.flight_slot} 航線營收已入帳！**\n營收：**${fmt(result.flight.gross_revenue)}**｜本航班淨收益：**${fmt(result.profit)}**\n目前金庫：**${fmt(result.next)}**`;
      return i.update({...airlineDashboardPayload(i.guildId,ownerId,notice),components:airlineDashboardComponents(i.guildId,ownerId)});
    } catch(error) {
      return i.reply({content:`⚠️ 無法領取營收：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('airline_claim:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有航空公司擁有者可以領取營收。',ephemeral:true});
    try {
      const flight=firstCompletedAirlineFlight(i.guildId,ownerId);
      const result=claimAirlineRevenue(i.guildId,ownerId,flight?.id);
      const notice=`💰 **機位 #${result.flight.flight_slot} 航線營收已入帳！**\n營收：**${fmt(result.flight.gross_revenue)}**｜本航班淨收益：**${fmt(result.profit)}**\n目前金庫：**${fmt(result.next)}**`;
      return i.update({...airlineDashboardPayload(i.guildId,ownerId,notice),components:airlineDashboardComponents(i.guildId,ownerId)});
    } catch(error) {
      return i.reply({content:`⚠️ 無法領取營收：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('airline_refresh:')&&i.guildId) {
    const ownerId=i.customId.split(':')[1];
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有航空公司擁有者可以操作。',ephemeral:true});
    return i.update({...airlineDashboardPayload(i.guildId,ownerId),components:airlineDashboardComponents(i.guildId,ownerId)});
  }
  if(i.isButton()&&i.customId.startsWith('transport_register:')&&i.guildId) {
    const [,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有交通場站擁有者可以註冊公司行號。',ephemeral:true});
    const type=transportBusinessTypes[businessType];
    if(!type) return i.reply({content:'⚠️ 找不到這個交通事業類型。',ephemeral:true});
    if(businessTransportCompany(i.guildId,ownerId,businessType)) return i.reply({content:`⚠️ 你已經註冊過${type.name}公司行號。`,ephemeral:true});
    if(!ownedTransportBusinessStations(i.guildId,ownerId,businessType).length) return i.reply({content:`⚠️ 請先購買${type.stationLabel}。`,ephemeral:true});
    const input=new TextInputBuilder().setCustomId('company_name').setLabel(`${type.name}公司名稱｜手續費 ${fmt(TRANSPORT_REGISTRATION_FEE)}`).setPlaceholder(businessType==='rail'?'例如：澳門星軌鐵路':businessType==='coach'?'例如：金灣城際客運':'例如：皇冠港物流').setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(30).setRequired(true);
    return i.showModal(new ModalBuilder().setCustomId(`transport_register_modal:${ownerId}:${businessType}`).setTitle(`🏢 註冊${type.name}公司`).addComponents(new ActionRowBuilder().addComponents(input)));
  }
  if(i.isModalSubmit()&&i.customId.startsWith('transport_register_modal:')&&i.guildId) {
    const [,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有交通場站擁有者可以註冊公司行號。',ephemeral:true});
    try {
      const company=registerTransportBusinessCompany(i.guildId,ownerId,businessType,i.fields.getTextInputValue('company_name'));
      return i.update({...transportBusinessDashboardPayload(i.guildId,ownerId,businessType,`✅ **${company.company_name}** 註冊完成，已支付 **${fmt(TRANSPORT_REGISTRATION_FEE)}** 手續費。此公司與其他交通事業分開運行。`),components:transportBusinessDashboardComponents(i.guildId,ownerId,businessType)});
    } catch(error) {
      return i.reply({content:`⚠️ 註冊失敗：${error.message}`,ephemeral:true});
    }
  }
  if(i.isStringSelectMenu()&&['transport_station:','transport_vehicle:','transport_route:'].some(prefix=>i.customId.startsWith(prefix))&&i.guildId) {
    const [kind,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有公司行號擁有者可以變更營運配置。',ephemeral:true});
    const columns={transport_station:'station_id',transport_vehicle:'vehicle_id',transport_route:'route_id'};
    try {
      updateTransportBusinessSelection(i.guildId,ownerId,businessType,columns[kind],i.values[0]);
      const notice=kind==='transport_station'?'✅ 營運場站已更新；請選擇相符路線。':kind==='transport_vehicle'?'✅ 事業載具已更新；開始營運前不會扣款。':'✅ 營運路線已更新；開始營運前不會扣款。';
      return i.update({...transportBusinessDashboardPayload(i.guildId,ownerId,businessType,notice),components:transportBusinessDashboardComponents(i.guildId,ownerId,businessType)});
    } catch(error) {
      return i.reply({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('transport_start:')&&i.guildId) {
    const [,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有公司行號擁有者可以開始營運。',ephemeral:true});
    try {
      const result=startTransportBusinessOperation(i.guildId,ownerId,businessType);
      if(result.requiresStrikeResolution) return i.update({embeds:[transportStrikeEmbed(i.guildId,ownerId,businessType,result.incident)],components:transportStrikeComponents(ownerId,businessType,result.incident)});
      const notice=transportOperationStartedNotice(result,businessType);
      return i.update({...transportBusinessDashboardPayload(i.guildId,ownerId,businessType,notice),components:transportBusinessDashboardComponents(i.guildId,ownerId,businessType)});
    } catch(error) {
      return i.reply({content:`⚠️ 無法開始營運：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('transport_claim:')&&i.guildId) {
    const [,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有公司行號擁有者可以領取營收。',ephemeral:true});
    try {
      const result=claimTransportBusinessRevenue(i.guildId,ownerId,businessType);
      const notice=`💰 **${transportBusinessTypes[businessType].name}營收已入帳！**\n營收：**${fmt(result.operation.gross_revenue)}**｜本次淨收益：**${fmt(result.profit)}**\n目前金庫：**${fmt(result.next)}**`;
      return i.update({...transportBusinessDashboardPayload(i.guildId,ownerId,businessType,notice),components:transportBusinessDashboardComponents(i.guildId,ownerId,businessType)});
    } catch(error) {
      return i.reply({content:`⚠️ 無法領取營收：${error.message}`,ephemeral:true});
    }
  }
  if(i.isButton()&&i.customId.startsWith('transport_refresh:')&&i.guildId) {
    const [,ownerId,businessType]=i.customId.split(':');
    if(i.user.id!==ownerId) return i.reply({content:'⚠️ 只有公司行號擁有者可以操作。',ephemeral:true});
    return i.update({...transportBusinessDashboardPayload(i.guildId,ownerId,businessType),components:transportBusinessDashboardComponents(i.guildId,ownerId,businessType)});
  }
  if(i.isButton()&&(i.customId.startsWith('pvp_race_accept:')||i.customId.startsWith('pvp_race_reject:'))&&i.guildId) {
    const token=i.customId.split(':')[1],session=pvpRaceSessions.get(token);
    if(!session||session.expiresAt<Date.now()||session.status!=='pending') return i.reply({content:'這項 PVP 挑戰已失效。',ephemeral:true});
    if(i.user.id!==session.opponentId) return i.reply({content:'只有被挑戰的玩家可以回應。',ephemeral:true});
    if(i.customId.startsWith('pvp_race_reject:')) {
      session.status='done';pvpRaceSessions.delete(token);
      return i.update({embeds:[new EmbedBuilder().setColor(0x6C757D).setTitle('PVP 挑戰已拒絕').setDescription(`**${session.names[session.opponentId]}** 拒絕了這場對決。`)],components:[pvpRaceChallengeRow(token,true)]});
    }
    for(const id of [session.challengerId,session.opponentId]) {
      if(otherActiveRaceForUser(session.guildId,id,token)) return i.reply({content:`${session.names[id]} 已在其他競賽中。`,ephemeral:true});
      if(!raceChoices(session.guildId,id,session.type).length) return i.reply({content:`${session.names[id]} 沒有可參賽的${session.type==='vehicle'?'車輛':'寵物'}。`,ephemeral:true});
      try{validBet(session.guildId,id,session.bet);}catch(error){return i.reply({content:`${session.names[id]}：${error.message}`,ephemeral:true});}
      if(jailRemaining(session.guildId,id)||hospitalRemaining(session.guildId,id)) return i.reply({content:`${session.names[id]} 目前無法參加遊戲。`,ephemeral:true});
    }
    session.status='selecting';session.expiresAt=Date.now()+2*60*1000;
    return i.update(pvpRacePayload(token,session,i.user.id));
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('pvp_race_select:')&&i.guildId) {
    const [,token,ownerId]=i.customId.split(':'),session=pvpRaceSessions.get(token);
    if(!session||session.status!=='selecting'||session.expiresAt<Date.now()) return i.reply({content:'這場 PVP 選擇已失效。',ephemeral:true});
    if(i.user.id!==ownerId) return i.reply({content:'這不是你的參賽者選單。',ephemeral:true});
    if(![session.challengerId,session.opponentId].includes(ownerId)) return i.reply({content:'你不在這場 PVP 中。',ephemeral:true});
    if(!raceChoiceInfo(session.guildId,ownerId,session.type,i.values[0])) return i.reply({content:'這個參賽資產已不存在。',ephemeral:true});
    session.selections[ownerId]=i.values[0];
    return i.update(pvpRacePayload(token,session,ownerId));
  }
  if(i.isButton()&&i.customId.startsWith('pvp_race_start:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=pvpRaceSessions.get(token);
    if(!session||session.status!=='selecting'||session.expiresAt<Date.now()) return i.reply({content:'這場 PVP 已失效。',ephemeral:true});
    if(i.user.id!==session.challengerId) return i.reply({content:'只有挑戰者可以開始比賽。',ephemeral:true});
    if(!session.selections[session.challengerId]||!session.selections[session.opponentId]) return i.reply({content:'雙方都選好參賽者後才能開始。',ephemeral:true});
    session.status='running';session.expiresAt=Date.now()+5*60*1000;
    await i.deferUpdate();
    try{return await runPvpCompetition(i,token,session);}catch(error){
      if(session.charged&&!session.settled){for(const id of [session.challengerId,session.opponentId]) changeBalance(session.guildId,id,session.bet,'pvp_wager',id,'PVP 異常退款');session.settled=true;}
      session.status='done';pvpRaceSessions.delete(token);
      return i.editReply({content:`⚠️ ${error.message}${session.charged?'（下注已退回）':''}`,embeds:[],components:[],attachments:[]});
    }
  }
  if(i.isButton()&&(i.customId.startsWith('liar_dice_accept:')||i.customId.startsWith('liar_dice_reject:'))&&i.guildId) {
    const token=i.customId.split(':')[1],session=liarDiceSessions.get(token);
    if(!session||session.guildId!==i.guildId||session.status!=='pending'||session.expiresAt<Date.now()) return i.reply({content:'這項骰盅吹牛挑戰已失效。',ephemeral:true});
    if(i.user.id!==session.opponentId) return i.reply({content:'只有被挑戰的玩家可以回應。',ephemeral:true});
    if(i.customId.startsWith('liar_dice_reject:')) {
      if(session.timer) clearTimeout(session.timer);
      session.status='done';liarDiceSessions.delete(token);
      return i.update({embeds:[new EmbedBuilder().setColor(0x607D8B).setTitle('🏳️ 骰盅吹牛挑戰已拒絕').setDescription(`**${session.names[session.opponentId]}** 拒絕了 **${session.names[session.challengerId]}** 的挑戰。`)],components:[liarDiceChallengeRow(token,true)]});
    }
    for(const id of liarDicePlayerIds(session)) {
      if(liarDiceActiveForUser(session.guildId,id,token)) return i.reply({content:`${session.names[id]} 已經有另一場骰盅吹牛正在進行。`,ephemeral:true});
      if(jailRemaining(session.guildId,id)||hospitalRemaining(session.guildId,id)) return i.reply({content:`${session.names[id]} 目前無法參加遊戲。`,ephemeral:true});
      try { validBet(session.guildId,id,session.bet); }
      catch(error) { return i.reply({content:`${session.names[id]}：${error.message}`,ephemeral:true}); }
      const needed=staminaCost(session.guildId,id,5);
      if(stamina(session.guildId,id)<needed) return i.reply({content:`${session.names[id]} 體力不足，需要 ${needed} 點。`,ephemeral:true});
    }
    try {
      lockLiarDiceWagers(session);
      session.charged=true;
      for(const id of liarDicePlayerIds(session)) consumeStamina(session.guildId,id,5);
    } catch(error) {
      if(session.charged&&!session.settled) { settleLiarDiceWagers(session);session.settled=true; }
      session.status='done';liarDiceSessions.delete(token);
      return i.reply({content:`無法開始對局：${error.message}${session.charged?'（下注已退回）':''}`,ephemeral:true});
    }
    session.status='playing';
    session.dice={[session.challengerId]:liarDiceRoll(),[session.opponentId]:liarDiceRoll()};
    session.currentId=session.challengerId;
    session.bid=null;
    session.lastAction=null;
    session.expiresAt=Date.now()+2*60*1000;
    await i.update({content:'',embeds:[liarDiceGameEmbed(session)],components:[liarDiceActionRow(token)]});
    scheduleLiarDiceExpiry(token);
    return;
  }
  if(i.isButton()&&i.customId.startsWith('liar_dice_view:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=liarDiceSessions.get(token);
    if(!session||session.guildId!==i.guildId||session.status!=='playing') return i.reply({content:'這場骰盅吹牛已經結束或失效。',ephemeral:true});
    if(!liarDicePlayerIds(session).includes(i.user.id)) return i.reply({content:'你不是這場對局的玩家。',ephemeral:true});
    return i.reply({content:liarDicePrivateText(session,i.user.id),ephemeral:true});
  }
  if(i.isButton()&&i.customId.startsWith('liar_dice_bid:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=liarDiceSessions.get(token);
    if(!session||session.guildId!==i.guildId||session.status!=='playing'||session.expiresAt<Date.now()) return i.reply({content:'這場骰盅吹牛已經結束或失效。',ephemeral:true});
    if(i.user.id!==session.currentId) return i.reply({content:'現在還沒輪到你喊骰。',ephemeral:true});
    const quantityInput=new TextInputBuilder().setCustomId('quantity').setLabel('骰子數量（1～10）').setPlaceholder(session.bid?`必須高於目前 ${session.bid.quantity} 顆 ${session.bid.face} 點`:'例如：3').setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(2).setRequired(true);
    const faceInput=new TextInputBuilder().setCustomId('face').setLabel('骰子點數（只能輸入 2～6）').setPlaceholder('例如：4').setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(1).setRequired(true);
    return i.showModal(new ModalBuilder().setCustomId(`liar_dice_bid_modal:${token}`).setTitle('📣 喊骰').addComponents(new ActionRowBuilder().addComponents(quantityInput),new ActionRowBuilder().addComponents(faceInput)));
  }
  if(i.isModalSubmit()&&i.customId.startsWith('liar_dice_bid_modal:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=liarDiceSessions.get(token);
    if(!session||session.guildId!==i.guildId||session.status!=='playing'||session.expiresAt<Date.now()) return i.reply({content:'這場骰盅吹牛已經結束或失效。',ephemeral:true});
    if(i.user.id!==session.currentId) return i.reply({content:'現在還沒輪到你喊骰。',ephemeral:true});
    const quantity=Number(i.fields.getTextInputValue('quantity')),face=Number(i.fields.getTextInputValue('face'));
    if(!Number.isInteger(quantity)||quantity<1||quantity>10) return i.reply({content:'骰子數量必須是 1～10 的整數。',ephemeral:true});
    if(!Number.isInteger(face)||face<2||face>6) return i.reply({content:'骰子點數只能輸入 2～6；1 點是百搭，不單獨喊。',ephemeral:true});
    if(session.bid&&!(quantity>session.bid.quantity||(quantity===session.bid.quantity&&face>session.bid.face))) return i.reply({content:`喊注必須高於目前的 ${session.bid.quantity} 顆 ${session.bid.face} 點。請增加數量，或在相同數量提高點數。`,ephemeral:true});
    session.bid={quantity,face,bidderId:i.user.id};
    session.lastAction=`**${session.names[i.user.id]}** 喊 **${quantity} 顆 ${face} 點**`;
    session.currentId=liarDiceOtherPlayer(session,i.user.id);
    session.expiresAt=Date.now()+2*60*1000;
    await i.update({embeds:[liarDiceGameEmbed(session)],components:[liarDiceActionRow(token)]});
    scheduleLiarDiceExpiry(token);
    return;
  }
  if(i.isButton()&&i.customId.startsWith('liar_dice_call:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=liarDiceSessions.get(token);
    if(!session||session.guildId!==i.guildId||session.status!=='playing'||session.expiresAt<Date.now()) return i.reply({content:'這場骰盅吹牛已經結束或失效。',ephemeral:true});
    if(i.user.id!==session.currentId) return i.reply({content:'現在還沒輪到你抓吹牛。',ephemeral:true});
    if(!session.bid) return i.reply({content:'目前還沒有人喊骰，不能抓吹牛。',ephemeral:true});
    const callerId=i.user.id,bidderId=session.bid.bidderId;
    const allDice=liarDicePlayerIds(session).flatMap(id=>session.dice[id]);
    const actual=allDice.filter(value=>value===1||value===session.bid.face).length;
    const bidTrue=actual>=session.bid.quantity;
    const winnerId=bidTrue?bidderId:callerId,loserId=liarDiceOtherPlayer(session,winnerId);
    session.status='done';
    if(session.timer) clearTimeout(session.timer);
    const settlement=settleLiarDiceWagers(session,winnerId);
    session.settled=true;
    liarDiceSessions.delete(token);
    const diceLines=liarDicePlayerIds(session).map(id=>`**${session.names[id]}**：${session.dice[id].map(value=>liarDiceFaces[value-1]).join(' ')}　（${session.dice[id].join('、')}）`).join('\n');
    const rakeText=settlement?.rake?`\n🏦 高額賭局抽成 ${Math.round(settlement.rakeRate*100)}%：**${fmt(settlement.rake)}**`:'';
    const resultText=`${diceLines}\n\n最後喊注：**${session.bid.quantity} 顆 ${session.bid.face} 點**\n實際符合：**${actual} 顆**（包含百搭 1 點）\n\n${bidTrue?`✅ 喊注成立，抓吹牛失敗！`:`🫵 喊注不足，成功抓到吹牛！`}\n🏆 **${session.names[winnerId]}** 擊敗 **${session.names[loserId]}**，實際入帳 **${fmt(settlement.credited)}**。${rakeText}\n\n${liarDicePlayerIds(session).map(id=>`${session.names[id]} 金庫：**${fmt(balance(session.guildId,id))}**`).join('\n')}`;
    return i.update({embeds:[liarDiceGameEmbed(session,resultText)],components:[]});
  }
  if(i.isStringSelectMenu()&&i.customId.startsWith('race_select:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=raceSessions.get(token);
    if(!session||session.expiresAt<Date.now()) return i.reply({content:'這場競賽選擇已失效，請重新輸入指令。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'這不是你的競賽選單。',ephemeral:true});
    const selected=raceChoiceInfo(session.guildId,session.userId,session.type,i.values[0]);
    if(!selected) return i.reply({content:'這個參賽資產已不存在。',ephemeral:true});
    session.selectedId=i.values[0];
    return i.update(raceSelectionPayload(token,session));
  }
  if(i.isButton()&&i.customId.startsWith('race_start:')&&i.guildId) {
    const token=i.customId.split(':')[1],session=raceSessions.get(token);
    if(!session||session.expiresAt<Date.now()) return i.reply({content:'這場競賽已失效，請重新輸入指令。',ephemeral:true});
    if(i.user.id!==session.userId) return i.reply({content:'只有建立競賽的玩家可以開始。',ephemeral:true});
    if(session.running) return i.reply({content:'競賽已經開始。',ephemeral:true});
    if(!session.selectedId) return i.reply({content:'請先從下拉選單選擇參賽者。',ephemeral:true});
    session.running=true;
    await i.deferUpdate();
    try {
      return await runCompetition(i,token,session);
    } catch(error) {
      raceSessions.delete(token);
      return i.editReply({content:`⚠️ ${error.message}`,embeds:[],components:[],attachments:[]});
    }
  }
  if(i.isButton()&&i.customId.startsWith('burglary_join:')&&i.guildId) {
    const token=i.customId.split(':')[1],lobby=burglaryLobbies.get(token);
    if(!lobby||lobby.guildId!==i.guildId) return i.reply({content:'這個闖空門隊伍已失效。',ephemeral:true});
    if(lobby.targetId===i.user.id) return i.reply({content:'你不能加入準備闖入自己住處的隊伍。',ephemeral:true});
    if(lobby.members.has(i.user.id)) return i.reply({content:'你已經在隊伍裡。',ephemeral:true});
    if(lobby.members.size>=4) return i.reply({content:'闖空門隊伍最多 4 人。',ephemeral:true});
    if(jailRemaining(i.guildId,i.user.id)||hospitalRemaining(i.guildId,i.user.id)) return i.reply({content:'你目前無法行動。',ephemeral:true});
    lobby.members.add(i.user.id);
    return i.update({embeds:[burglaryLobbyEmbed(lobby)],components:[burglaryLobbyRow(token)]});
  }
  if(i.isButton()&&i.customId.startsWith('burglary_cancel:')&&i.guildId) {
    const token=i.customId.split(':')[1],lobby=burglaryLobbies.get(token);
    if(!lobby||lobby.guildId!==i.guildId) return i.reply({content:'這個闖空門隊伍已失效。',ephemeral:true});
    if(i.user.id!==lobby.leaderId) return i.reply({content:'只有隊長可以取消行動。',ephemeral:true});
    burglaryLobbies.delete(token);
    return i.update({embeds:[burglaryLobbyEmbed(lobby).setColor(0x777777).setTitle('✖️ 闖空門行動已取消')],components:[burglaryLobbyRow(token,true)]});
  }
  if(i.isButton()&&i.customId.startsWith('burglary_start:')&&i.guildId) {
    const token=i.customId.split(':')[1],lobby=burglaryLobbies.get(token);
    if(!lobby||lobby.guildId!==i.guildId) return i.reply({content:'這個闖空門隊伍已失效。',ephemeral:true});
    if(i.user.id!==lobby.leaderId) return i.reply({content:'只有隊長可以開始行動。',ephemeral:true});
    const members=[...lobby.members];
    for(const id of members) {
      if(jailRemaining(i.guildId,id)||hospitalRemaining(i.guildId,id)) return i.reply({content:`<@${id}> 目前無法行動。`,ephemeral:true});
      const cost=staminaCost(i.guildId,id,10);
      if(stamina(i.guildId,id)<cost) return i.reply({content:`<@${id}> 體力不足，需要 ${cost} 點。`,ephemeral:true});
    }
    burglaryLobbies.delete(token);
    for(const id of members) consumeStamina(i.guildId,id,10);
    await i.update({embeds:[new EmbedBuilder().setColor(0x455A64).setTitle('🏚️ 多人闖空門行動中…').setDescription(`${members.map(id=>`<@${id}>`).join('、')} 悄悄潛入目標，正在搜索值錢物品……`)],components:[burglaryLobbyRow(token,true)]});
    await sleep(1600);
    const success=Math.random()<burglarySuccessRate(members.length);
    if(success) {
      let total=0;
      if(lobby.targetId) {
        const targetCoins=balance(i.guildId,lobby.targetId);
        if(targetCoins>0) {
          total=randomBurglaryTheft(targetCoins);
          changeBalance(i.guildId,lobby.targetId,-total,'theft',lobby.leaderId,`遭 ${members.length} 人闖空門`);
        }
      } else total=Math.min(5000,(Math.floor(Math.random()*1801)+1200)*members.length);
      const base=Math.floor(total/members.length),remainder=total%members.length;
      const payouts=members.map((id,index)=>{
        const amount=base+(index<remainder?1:0),before=balance(i.guildId,id);
        const after=changeBalance(i.guildId,id,amount,lobby.targetId?'theft':'job',lobby.leaderId,'多人闖空門分贓');
        return `<@${id}>：**${fmt(after-before)}**`;
      });
      const targetText=lobby.targetId?`<@${lobby.targetId}> 的住處`:'無人住宅';
      const description=total?`隊伍成功洗劫 ${targetText}，總收益 **${fmt(total)}**。\n\n${payouts.join('\n')}`:`${targetText} 裡沒有任何可帶走的金幣。`;
      return i.editReply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle(total?'💰 多人闖空門成功！':'🕸️ 撲了個空！').setDescription(description)],components:[]});
    }
    const releaseAt=Date.now()+2*60*1000;
    for(const id of members) {
      db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(i.guildId,id,releaseAt,'多人闖空門被逮捕');
      db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(i.guildId,id);
      db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(i.guildId,id);
    }
    return i.editReply({embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle('🚨 多人闖空門失敗！').setDescription(`警報大響，全隊 ${members.map(id=>`<@${id}>`).join('、')} 都被逮捕，關進迷子的小黑屋 **2 分鐘**。${jailExitPromptText(releaseAt,{plural:true})}`)],components:jailExitRows(releaseAt)});
  }
  if(i.isButton()&&i.customId.startsWith('jenga_')&&i.guildId) {
    const [action,token,indexText]=i.customId.split(':'),session=jengaGames.get(token);
    if(!session||session.expiresAt<Date.now()) {
      if(session&&!session.settled) settleGamePayout(session.guildId,session.userId,session.bet,0,'抽積木',{allIn:session.allIn});
      jengaGames.delete(token);
      return i.reply({content:'⚠️ 這場抽積木已逾時，下注視為放棄。',ephemeral:true});
    }
    if(i.user.id!==session.userId) return i.reply({content:'⚠️ 只有本局玩家可以抽積木。',ephemeral:true});
    if(action==='jenga_cash') {
      if(session.pulls<1) return i.reply({content:'⚠️ 至少成功抽出一塊積木才能收手。',ephemeral:true});
      const payout=Math.floor(session.bet*jengaCurrentMultiplier(session));
      const settlement=settleGamePayout(session.guildId,session.userId,session.bet,payout,'抽積木',{allIn:session.allIn});
      session.settled=true;
      jengaGames.delete(token);
      return i.update({embeds:[jengaSettlementEmbed(session,settlement)],components:settlement.dog?[dogChaseRow(session.userId,settlement.stolen)]:[]});
    }
    if(action!=='jenga_pull') return;
    const blockIndex=Number(indexText),block=session.blocks[blockIndex];
    if(!block) return i.reply({content:'⚠️ 找不到這塊積木。',ephemeral:true});
    if(Math.random()<block.risk) {
      const settlement=settleGamePayout(session.guildId,session.userId,session.bet,0,'抽積木',{allIn:session.allIn});
      session.settled=true;
      jengaGames.delete(token);
      return i.update({embeds:[jengaSettlementEmbed(session,settlement,{collapsed:true})],components:[]});
    }
    session.pulls+=1;
    session.riskBonus=Number((session.riskBonus+block.bonus).toFixed(2));
    if(session.pulls>=jengaPayoutMultipliers.length) {
      const payout=Math.floor(session.bet*jengaCurrentMultiplier(session));
      const settlement=settleGamePayout(session.guildId,session.userId,session.bet,payout,'抽積木',{allIn:session.allIn});
      incrementAchievementProgress(session.guildId,session.userId,'jengaCompletions');
      session.settled=true;
      jengaGames.delete(token);
      return i.update({embeds:[jengaSettlementEmbed(session,settlement,{completed:true})],components:settlement.dog?[dogChaseRow(session.userId,settlement.stolen)]:[]});
    }
    session.blocks=jengaRoundBlocks(session.pulls);
    session.expiresAt=Date.now()+5*60*1000;
    setTimeout(()=>{
      const current=jengaGames.get(token);
      if(current&&!current.settled&&current.expiresAt<=Date.now()) {
        settleGamePayout(current.guildId,current.userId,current.bet,0,'抽積木',{allIn:current.allIn});
        jengaGames.delete(token);
      }
    },5*60*1000+1000);
    return i.update({embeds:[jengaGameEmbed(session,`✅ 成功抽出**${['左側','中間','右側'][blockIndex]}的${block.name}積木**！高塔開始搖晃，現在要收手，還是繼續？`)],components:jengaGameRows(token,session)});
  }
  if(i.isButton()&&i.customId.startsWith('transfer_mizi_')&&i.guildId) {
    const [operation,transferIdText,senderId]=i.customId.split(':');
    if(i.user.id!==senderId) return i.reply({content:'⚠️ 只有原轉帳玩家可以決定是否追擊迷子。',ephemeral:true});
    const transferId=Number(transferIdText),action=operation==='transfer_mizi_chase'?'chase':operation==='transfer_mizi_abandon'?'abandon':null;
    if(!Number.isSafeInteger(transferId)||!action) return i.reply({content:'⚠️ 這個轉帳事件按鈕無效。',ephemeral:true});
    try {
      const result=resolveMiziTransfer(i.guildId,transferId,senderId,action);
      const chased=action==='chase';
      return i.update({
        content:`<@${result.sender_id}> <@${result.recipient_id}>`,
        embeds:[new EmbedBuilder()
          .setColor(chased?0x2ECC71:0x6C757D)
          .setTitle(chased?'🏃 追擊成功｜已從迷子手中取回款項':'🏳️ 已放棄追擊迷子')
          .setDescription(chased
            ? `<@${result.sender_id}> 已取回遭盜領的 **${fmt(result.senderRecovered)}** 金幣。\n這筆轉帳已取消，<@${result.recipient_id}> 未收到款項；原先支付的 **${fmt(result.fee)}** 手續費不退還。`
            : `<@${result.sender_id}> 決定放棄追擊，遭盜領的 **${fmt(result.amount)}** 金幣已永久損失。\n<@${result.recipient_id}> 未收到款項；原先支付的 **${fmt(result.fee)}** 手續費不退還。`)
          .addFields({name:'轉帳玩家目前金庫',value:fmt(result.senderBalance),inline:true})
          .setFooter({text:`轉帳事件編號 #${transferId}`})
          .setTimestamp()],
        components:[miziTransferRow(transferId,senderId,true)]
      });
    } catch(error) {
      return i.reply({content:`⚠️ ${error.message}`,ephemeral:true});
    }
  }
  if (!i.isChatInputCommand() || !i.guildId) return;
  const g=i.guildId, u=i.user.id;
  const hubRoutes={
    玩家:{金庫:'金庫',資料:'個人資料',生涯:'賭城生涯',成就:'成就',造型:'個人造型',遊戲:'網頁遊戲',搶劫:'搶劫日誌',稱號:'稱號'},
    日常:{領取:'每日',增益:'每日增益',體力:'體力',回體力:'每日回體力'},
    補給:{商城:'商城',背包:'背包',購買:'購買',使用:'使用'},
    寵物:{商店:'寵物店',我的:'我的寵物'}
  };
  const hubRoute=hubRoutes[i.commandName];
  const routedCommand=hubRoute?hubRoute[i.options.getSubcommand()]||i.commandName:i.commandName;
  if(routedCommand==='搶劫日誌') return i.reply({embeds:[heistCampaignEmbed(g,u)],ephemeral:true});
  try {
    if (routedCommand==='金庫') {
      const target=i.options.getUser('玩家') || i.user;
      return i.reply({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('🏦 玩家金庫').setDescription(`${target} 目前擁有 **${fmt(balance(g,target.id))}**`)]});
    }
    if(i.commandName==='轉帳') {
      const recipient=i.options.getUser('收款人',true),amount=i.options.getInteger('金額',true);
      if(recipient.bot) throw new Error('不能轉帳給機器人帳號');
      if(recipient.id===u) throw new Error('不能轉帳給自己');
      const result=createPlayerTransfer(g,u,recipient.id,amount);
      if(result.event==='mizi_theft') {
        return i.reply({
          content:`${recipient}`,
          embeds:[new EmbedBuilder()
            .setColor(0xD35400)
            .setTitle('🕶️ 隨機事件｜迷子盜領款項')
            .setDescription(`轉帳途中，迷子盜領了 **${fmt(result.amount)}** 金幣！\n${recipient} 目前尚未收到款項。原轉帳玩家可選擇追擊並取回本金，或放棄追擊。`)
            .addFields(
              {name:'原始轉帳金額',value:fmt(result.amount),inline:true},
              {name:'2% 手續費',value:fmt(result.fee),inline:true},
              {name:'本次已扣款',value:fmt(result.totalCharged),inline:true},
              {name:'轉帳玩家剩餘金幣',value:fmt(result.senderBalance),inline:true}
            )
            .setFooter({text:`只有原轉帳玩家可以操作｜轉帳事件編號 #${result.transferId}`})
            .setTimestamp()],
          components:[miziTransferRow(result.transferId,u)]
        });
      }
      if(result.event==='extra_zero') {
        return i.reply({
          content:`${recipient}`,
          embeds:[new EmbedBuilder()
            .setColor(0x9B59B6)
            .setTitle('⌨️ 隨機事件｜多按了一個 0！')
            .setDescription(`原始轉帳 **${fmt(result.amount)}** 後面多出一個 0，${recipient} 實際收到 **${fmt(result.recipientReceived)}**！\n額外的 **${fmt(result.extraFromVault)}** 已由賭場中央寶庫支付，轉帳玩家仍只負擔原始本金與 2% 手續費。`)
            .addFields(
              {name:'轉帳玩家實付',value:fmt(result.totalCharged),inline:true},
              {name:'2% 手續費',value:fmt(result.fee),inline:true},
              {name:'收款人入帳',value:fmt(result.recipientReceived),inline:true},
              {name:'轉帳玩家剩餘',value:fmt(result.senderBalance),inline:true},
              {name:'收款人目前金庫',value:fmt(result.recipientBalance),inline:true},
              {name:'賭場寶庫餘額',value:fmt(result.vaultBalance),inline:true}
            )
            .setFooter({text:`轉帳編號 #${result.transferId}`})
            .setTimestamp()]
        });
      }
      return i.reply({
        content:`${recipient}`,
        embeds:[new EmbedBuilder()
          .setColor(0x2ECC71)
          .setTitle('💸 玩家轉帳完成')
          .setDescription(`${i.user} 已轉帳 **${fmt(result.amount)}** 金幣給 ${recipient}。`)
          .addFields(
            {name:'轉帳本金',value:fmt(result.amount),inline:true},
            {name:'2% 手續費',value:fmt(result.fee),inline:true},
            {name:'合計扣款',value:fmt(result.totalCharged),inline:true},
            {name:'轉帳玩家剩餘',value:fmt(result.senderBalance),inline:true},
            {name:'收款人目前金庫',value:fmt(result.recipientBalance),inline:true}
          )
          .setFooter({text:`手續費已存入賭場中央寶庫｜轉帳編號 #${result.transferId}`})
          .setTimestamp()]
      });
    }
    if(routedCommand==='成就') {
      const target=i.options.getUser('玩家')||i.user,state=syncAchievements(g,target.id),lines=achievementLines(g,target.id);
      const unlocked=state.unlocked.size,total=achievementDefinitions.length;
      const recent=state.newlyUnlocked.length?`\n\n🎉 本次新解鎖：${state.newlyUnlocked.map(item=>`**${item.name}**`).join('、')}`:'';
      return i.reply({embeds:[new EmbedBuilder().setColor(0xFFD54F).setAuthor({name:`${target.username} 的成就收藏`,iconURL:target.displayAvatarURL()}).setTitle(`🏆 成就進度 ${unlocked}/${total}`).setDescription(`${lines.join('\n\n')}${recent}`).setFooter({text:'符合條件的成就會在查看時自動補發'})]});
    }
    if(routedCommand==='稱號') {
      const selected=i.options.getString('選擇',true);
      if(selected==='clear') {
        db.prepare('DELETE FROM player_profiles WHERE guild_id=? AND user_id=?').run(g,u);
        return i.reply({content:'✅ 已取消目前裝備的個人稱號。',ephemeral:true});
      }
      if(!achievementTitleUnlocked(g,u,selected)) throw new Error(`你尚未解鎖稱號 ${profileTitles[selected]||selected}，請使用 /玩家 成就 查看條件`);
      db.prepare('INSERT INTO player_profiles(guild_id,user_id,title) VALUES(?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET title=excluded.title,updated_at=CURRENT_TIMESTAMP').run(g,u,selected);
      return i.reply({content:`✅ 已裝備個人稱號 **${profileTitles[selected]}**。`,ephemeral:true});
    }
    if(routedCommand==='賭城生涯') return i.reply({ephemeral:true,embeds:[careerHomeEmbed(g,u)],components:careerHomeComponents(g,u)});
    if(routedCommand==='個人造型') {
      if(!CHARACTER_STYLE_SYSTEM_ENABLED) return i.reply({content:'🛠️ 角色造型系統目前暫時關閉維護中。既有角色與資料都會完整保留。',ephemeral:true});
      return i.reply({ephemeral:true,...appearanceDiscordPayload(g,u)});
    }
    if(routedCommand==='網頁遊戲') {
      const url=gameActivityUrl(g,u,i.channelId);
      if(!url) throw new Error('網頁遊戲尚未完成設定，請稍後再試');
      return i.reply({
        ephemeral:true,
        embeds:[new EmbedBuilder().setColor(0x8B5CF6).setTitle('🎮 澳門最大賭場｜網頁遊戲大廳').setDescription('進入網站即可查看即時金庫、體力、資產、成就與四種交通事業；也能直接前往人物造型、網頁麻將，並領取每日免費體力恢復。').addFields(
          {name:'🔐 玩家專屬連結',value:'連結綁定你的 Discord 帳號與目前伺服器，30 分鐘後失效。'},
          {name:'🛡️ 安全規則',value:'所有金幣、資產與體力操作仍由 Oracle 伺服器驗證，瀏覽器不會自行計算餘額。'}
        )],
        components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('進入網頁遊戲').setEmoji('🎮').setStyle(ButtonStyle.Link).setURL(url))]
      });
    }
    if(routedCommand==='個人資料') {
      const target=i.options.getUser('玩家')||i.user,coins=balance(g,target.id),energy=stamina(g,target.id),maxEnergy=staminaMax(g,target.id);
      const ledger=db.prepare("SELECT COUNT(*) actions, SUM(CASE WHEN kind='payout' AND delta>0 THEN 1 ELSE 0 END) wins, SUM(CASE WHEN kind IN ('bet','duel_bet') THEN 1 ELSE 0 END) bets FROM ledger WHERE guild_id=? AND user_id=?").get(g,target.id);
      const earned=db.prepare("SELECT COALESCE(SUM(CASE WHEN delta>0 THEN delta ELSE 0 END),0) total FROM ledger WHERE guild_id=? AND user_id=?").get(g,target.id).total;
      const items=db.prepare('SELECT COALESCE(SUM(quantity),0) total FROM inventory WHERE guild_id=? AND user_id=?').get(g,target.id).total;
      const ownedAssets=assetsOf(g,target.id),assetCount=ownedAssets.reduce((sum,row)=>sum+row.quantity,0),assetValue=ownedAssets.reduce((sum,row)=>sum+(assetCatalog[row.asset_id]?.price||0)*row.quantity,0);
      const team=getTeam(g,target.id),jailed=jailRemaining(g,target.id),hospitalized=hospitalRemaining(g,target.id),achievementState=syncAchievements(g,target.id),career=careerProfile(g,target.id);
      const status=jailed?`🔒 小黑屋（${jailText(jailed)}）`:hospitalized?`🏥 住院（${jailText(hospitalized)}）`:'🟢 自由行動';
      const bars=Math.max(0,Math.min(10,Math.round(energy/maxEnergy*10))),equippedStyle=equippedCharacterStyle(g,target.id);
      const profileCharacterPath=equippedStyle?.style?.base?resolve(ACTIVITY_STATIC_ROOT,'appearance','characters',equippedStyle.character.image):null;
      const profileEmbed=new EmbedBuilder().setColor(0x5865F2).setAuthor({name:`${target.username} 的個人資料卡`,iconURL:target.displayAvatarURL()}).setThumbnail(target.displayAvatarURL({size:256})).setTitle(profileRank(coins)).setDescription(`⚡ ${'🟦'.repeat(bars)}${'⬛'.repeat(10-bars)} **${energy}/${maxEnergy}**`).addFields(
        {name:'💰 經濟',value:`金庫：${fmt(coins)}\n負債：${fmt(debt(g,target.id))}\n累積獲得：${fmt(earned)}`,inline:true},
        {name:'🎮 紀錄',value:`獲勝紀錄：${ledger.wins||0}\n下注次數：${ledger.bets||0}\n帳務活動：${ledger.actions||0}`,inline:true},
        {name:'🏷️ 特殊稱號',value:playerTitle(g,target.id),inline:true},
        {name:'✨ 角色造型',value:`${appearanceSummary(g,target.id)}\n完整造型已顯示在資料卡下方；使用 /玩家 造型 選擇或購買`,inline:false},
        {name:'🏆 成就收藏',value:`已解鎖：${achievementState.unlocked.size}/${achievementDefinitions.length}\n徽章：${achievementBadgeText(g,target.id)}\n使用 /玩家 成就 查看完整進度`,inline:true},
        {name:'🌆 賭城生涯',value:`總聲望：${fmt(career.total_reputation)}\n完成合約：${career.contracts_completed}\n使用 /玩家 生涯 接取城市委託`,inline:true},
        {name:'🏠 豪華資產',value:`持有數量：${assetCount}\n原價總值：${fmt(assetValue)}`,inline:true},
        {name:'🎒 社交與狀態',value:`背包物品：${items}\n隊伍：${team?`${teamDisplayName(team)}（${team.members.length} 人）`:'尚未加入'}\n狀態：${status}`,inline:false},
        {name:`${todayBuff().icon} 今日增益｜${todayBuff().name}`,value:todayBuff().text,inline:false}
      ).setFooter({text:`玩家 ID：${target.id}｜資料即時更新`});
      if(profileCharacterPath&&existsSync(profileCharacterPath)) {
        profileEmbed.setImage('attachment://profile-character.png');
        return i.reply({embeds:[profileEmbed],files:[new AttachmentBuilder(profileCharacterPath,{name:'profile-character.png'})]});
      }
      return i.reply({embeds:[profileEmbed]});
    }
    if(routedCommand==='每日增益') {
      const today=taipeiWeekday();
      const list=dailyBuffs.map((buff,index)=>`${index===today?'➡️':'　'} **${buff.day}｜${buff.icon} ${buff.name}**\n　${buff.text}`).join('\n');
      return i.reply({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('📅 每週增益輪替表').setDescription(`${list}\n\n每日於台北時間 **00:00** 自動切換。`)]});
    }
    if (i.commandName==='銀行') {
      const action=i.options.getSubcommand();
      if(action==='查詢') {
        const currentDebt=debt(g,u),credit=loanCreditProfile(g,u,currentDebt),available=Math.max(0,credit.limit-currentDebt),interestPercent=(LOAN_DAILY_INTEREST_RATE*100).toFixed(2).replace(/\.00$/,'');
        return i.reply({embeds:[new EmbedBuilder().setColor(0x1565C0).setTitle('🏛️ 虛擬金幣銀行').setDescription(`信用評等：**${credit.rating}**\n個人核貸上限：**${fmt(credit.limit)}**／最高 ${fmt(LOAN_LIMIT)}\n目前負債：**${fmt(currentDebt)}**\n目前可借：**${fmt(available)}**\n金庫餘額：**${fmt(balance(g,u))}**\n每日利率：**${interestPercent}% 複利**\n\n**額度評估明細**\n基本額度：${fmt(LOAN_BASE_LIMIT)}\n淨金庫貢獻：+${fmt(credit.walletCredit)}\n資產抵押價值：+${fmt(credit.assetCredit)}\n遊戲收入紀錄：+${fmt(credit.activityCredit)}\n良好還款紀錄：+${fmt(credit.repaymentCredit)}\n\n額度會隨淨資產、永久資產、非借款收入及還款紀錄調整；借入的金幣不會再次墊高額度。利息於台北時間跨日時累計。`)]});
      }
      const amount=i.options.getInteger('金額',true);
      const result=bankTransfer(g,u,amount,action==='借款'?'borrow':'repay');
      const interestPercent=(LOAN_DAILY_INTEREST_RATE*100).toFixed(2).replace(/\.00$/,'');
      return i.reply({embeds:[new EmbedBuilder().setColor(action==='借款'?0x35C46A:0xF5B942).setTitle(action==='借款'?'💵 借款成功':'✅ 還款成功').setDescription(`${action==='借款'?'已存入金庫':'已償還'}：**${fmt(amount)}**\n金庫餘額：${fmt(result.balance)}\n剩餘負債：${fmt(result.debt)}\n信用評等：**${result.rating}**\n個人核貸上限：**${fmt(result.limit)}**\n目前可借：**${fmt(Math.max(0,result.limit-result.debt))}**\n每日利率：**${interestPercent}% 複利**`)]});
    }
    if (routedCommand==='體力') {
      const current=stamina(g,u), max=staminaMax(g,u), bars=Math.round(current/max*10),claimed=dailyStaminaRestoreClaimed(g,u);
      return i.reply({embeds:[new EmbedBuilder().setColor(current>=max/2?0x35C46A:0xD94A4A).setTitle('⚡ 玩家體力').setDescription(`**${current}/${max}**\n${'🟩'.repeat(bars)}${'⬛'.repeat(10-bars)}\n\n每日免費回體力：**${claimed?'今日已使用':'可以使用 `/日常 回體力`'}**\n每天台北時間 00:00 重置；拍立得加成僅限當日。`)]});
    }
    if(routedCommand==='每日回體力') {
      const result=claimDailyStaminaRestore(g,u);
      return i.reply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('⚡ 每日免費體力恢復完成').setDescription(`本次免費恢復：**${result.restored} 點**\n恢復前：**${result.before}/${result.max}**\n目前體力：**${result.stamina}/${result.max}**\n\n今天的免費次數已使用；台北時間 00:00 後可再次使用。`).setTimestamp()]});
    }
    if (routedCommand==='商城') {
      const list=Object.values(shopItems).map(item=>`${item.name}｜**${fmt(item.price)}**｜${item.fullRestore?'回滿全部體力':item.maxBonus?`當日體力上限 **+${item.maxBonus}**`:`恢復 **${item.stamina}** 體力`}`).join('\n');
      return i.reply({embeds:[new EmbedBuilder().setColor(0x9C27B0).setTitle('🛒 體力商城').setDescription(`${list}\n\n使用 \`/補給 購買\` 選購，商品會放入背包。`)]});
    }
    if (routedCommand==='背包') {
      const rows=db.prepare('SELECT item_id,quantity FROM inventory WHERE guild_id=? AND user_id=? AND quantity>0').all(g,u);
      const list=rows.length?rows.map(row=>`${shopItems[row.item_id]?.name||row.item_id} × **${row.quantity}**`).join('\n'):'背包目前是空的。';
      return i.reply({embeds:[new EmbedBuilder().setColor(0x795548).setTitle('🎒 我的背包').setDescription(`${list}\n\n目前體力：**${stamina(g,u)}/${staminaMax(g,u)}**`)]});
    }
    if(routedCommand==='寵物店') return i.reply({embeds:[petShopOverviewEmbed()],components:petShopSelectRows(u)});
    if(routedCommand==='我的寵物') return i.reply({...petProfilePayload(g,u),components:petProfileComponents(g,u)});
    if(i.commandName==='資產商城') {
      return i.reply({ephemeral:true,...assetShopLandingPayload(g,u)});
    }
    if(i.commandName==='汽車盲盒內容') {
      const packId=i.options.getString('車包')||'standard',pack=blindBoxPacks[packId]||blindBoxPacks.standard;
      const publicIds=blindBoxPackPublicIds(packId),hiddenIds=blindBoxPackHiddenIds(packId);
      const list=publicIds.map(assetId=>{const asset=assetCatalog[assetId];return `• ${asset.name}｜**${asset.rarity}**｜**${blindBoxChanceLabel(assetId,packId)}**｜${assetBuffs[asset.buff].name}`;}).join('\n');
      const hiddenRate=blindBoxPackHiddenRate(packId);
      const hiddenText=hiddenIds.length
        ? packId==='standard'
          ? `\n\n**隱藏大獎｜總機率 ${hiddenRate}%**\n${hiddenIds.map(assetId=>{const asset=assetCatalog[assetId];return `• ${asset.name}｜**${blindBoxChanceLabel(assetId,packId)}**`;}).join('\n')}`
          : `\n\n🎴 另有 **${hiddenIds.length} 台未公開隱藏車**，合計出現率 **${hiddenRate}%**。`
        :'';
      const embed=new EmbedBuilder().setColor(pack.color).setTitle(`🎁 ${pack.name}｜內容一覽`).setDescription(`每盒售價：**${fmt(pack.price)} 金幣**｜消耗：**${pack.stamina} 體力**\n${pack.description}\n\n**公開獎池**\n${list}${hiddenText}\n\n請使用下方選單查看公開車款的圖片、說明與增益。`);
      const payload={embeds:[embed],components:[carBlindBoxCatalogRow(packId)]};
      if(pack.preview&&existsSync(assetPath(pack.preview))) {
        const imageName=`${packId}_pack_preview${extname(pack.preview)||'.jpg'}`;
        payload.files=[new AttachmentBuilder(assetPath(pack.preview),{name:imageName})];
        embed.setImage(`attachment://${imageName}`);
      }
      return i.reply(payload);
    }
    if(i.commandName==='投資') {
      const action=i.options.getSubcommand();
      await i.deferReply({ephemeral:true});
      if(action==='行情'||action==='持股') {
        const {quote,prices,tradable,session}=await stockMarket.market();
        const sessionLabel=session==='night'?'夜盤':'日盤';
        const status=session==='closed'?'休市':`${sessionLabel}｜${tradable?'可交易':'等待有效行情'}`;
        const sourceLabel=quote?.source==='night'?'夜盤・臺指期近月':'日盤・加權指數';
        const quoteStatus=quote?`${sourceLabel}：${quote.source_value.toLocaleString('zh-TW')}｜資料 <t:${Math.floor(quote.quoted_at/1000)}:R>`:'尚無可用指數資料';
        const positions=new Map(stockMarket.holdings(g,u).map(row=>[row.stock_id,row]));
        const rows=gameStocks.flatMap(stock=>{
          const label=`**${stock.id}｜${stock.name}**`;
          const price=prices[stock.id],owned=positions.get(stock.id);
          if(action==='行情') return [`${label}｜${stock.sector}｜敏感度 ${stock.sensitivity} 倍｜${price===null?'等待報價':fmt(price)+'/股'}`];
          if(!owned) return [];
          return [`${label}｜${owned.quantity} 股｜總成本 ${fmt(owned.total_cost)}${price===null?'':`｜估算市值 ${fmt(price*owned.quantity)}`}`];
        });
        return i.editReply([`**虛擬股市｜${status}**`,quoteStatus,...(rows.length?rows:['目前沒有持股。']),'遊戲金幣交易｜每筆手續費 0.5%（以整枚金幣進位）'].join('\n'));
      }
      const stockId=i.options.getString('股票',true),quantity=i.options.getInteger('股數',true);
      const result=await stockMarket.trade({interactionId:i.id,guildId:g,userId:u,stockId,side:action==='買入'?'buy':'sell',quantity});
      const stock=gameStocks.find(entry=>entry.id===stockId);
      return i.editReply([
        `**${action}成交｜${stock.name}**`,
        `${quantity} 股 × ${fmt(result.unit_price)}｜手續費 ${fmt(result.fee)}`,
        `${action==='買入'?'支付':'入帳'} ${fmt(result.amount)}｜金庫 ${fmt(result.balance_after)}`,
        ...(result.realized===null?[]:[`已實現損益：${result.realized<0?'−':'+'}${fmt(Math.abs(result.realized))}`])
      ].join('\n'));
    }
    if(i.commandName==='我的資產') {
      const target=i.options.getUser('玩家')||i.user,rows=assetBonusRows(g,target.id);
      const totalValue=rows.filter(row=>!row.temporary).reduce((sum,row)=>sum+(assetCatalog[row.asset_id]?.price||0)*row.quantity,0);
      const activeHideout=hideoutRecord(g,target.id),hideoutLabel=activeHideout?assetCatalog[activeHideout.property_id]?.name:null;
      const list=rows.length?assetCategories.map(category=>{
        const owned=rows.filter(row=>assetCatalog[row.asset_id]?.category===category);
        return owned.length?`**${category}**\n${owned.map(row=>`${assetCatalog[row.asset_id].name} × **${row.quantity}**｜${assetBuffLabel(row.asset_id,row.buff_id)}${row.temporary?`｜⏳ <t:${Math.floor(row.expires_at/1000)}:R>`:''}`).join('\n')}`:null;
      }).filter(Boolean).join('\n\n'):'目前沒有任何房地產或載具。';
      return i.reply({embeds:[new EmbedBuilder().setColor(0x1565C0).setAuthor({name:`${target.username} 的資產`,iconURL:target.displayAvatarURL()}).setDescription(`${list}\n\n🏚️ 目前藏身處：**${hideoutLabel||'尚未設定'}**\n資產原價總值：**${fmt(totalValue)}**`)]});
    }
    if(i.commandName==='世界首領') {
      await i.deferReply();
      const boss=worldBossForGuild(g);
      return i.editReply(worldBossPayload(g,u,boss));
    }
    if(i.commandName==='房地產') {
      await i.deferReply();
      return i.editReply(propertyBusinessPayload(g,u));
    }
    if(i.commandName==='藏身處') {
      const properties=ownedHideoutProperties(g,u);
      if(!properties.length) {
        return i.reply({embeds:[hideoutEmbed(g,u,'⚠️ 你目前沒有可設為藏身處的永久房地產，請先到資產商城購買。')],components:[]});
      }
      return i.reply({embeds:[hideoutEmbed(g,u)],components:hideoutComponents(g,u)});
    }
    if(i.commandName==='機場') {
      return i.reply({...airlineDashboardPayload(g,u,'ℹ️ 機場系統已整合至 `/交通事業`；此指令保留為航空運輸捷徑。'),components:airlineDashboardComponents(g,u),ephemeral:true});
    }
    if(i.commandName==='交通事業') {
      return replyTransportPanel(i,{embeds:[transportHubEmbed(g,u)],components:transportHubComponents(g,u)});
    }
    if(i.commandName==='改裝') {
      let assetId=i.options.getString('車輛');
      const supported=ownedVisualModVehicles(g,u);
      if(!assetId&&supported.length===1) assetId=supported[0].asset_id;
      if(!assetId) {
        if(!supported.length) throw new Error('你的車庫目前沒有已完成圖片改裝素材的車輛');
        const token=Math.random().toString(36).slice(2,10),session={guildId:g,userId:u,assetId:null,category:null,pending:null};
        vehicleModSessions.set(token,session); setTimeout(()=>vehicleModSessions.delete(token),10*60*1000);
        const embed=new EmbedBuilder().setColor(0x7C4DFF).setTitle('🔧 車庫改裝工坊').setDescription('請從下方選單選擇車輛。選定後會立即顯示車輛圖片、烤漆、輪框、寬體、引擎與懸吊選項。');
        const tutorial=takeVehicleModTutorial(g,u);
        return i.reply({embeds:tutorial?[tutorial,embed]:[embed],components:[vehicleModVehicleRow(token,g,u)]});
      }
      const asset=assetCatalog[assetId];
      if(!asset||!modifiableVehicleCategories.has(asset.category)||!vehicleHasVisualMods(assetId)) throw new Error('這輛車尚未完成圖片改裝素材');
      const owned=assetQuantity(g,u,assetId);
      if(!owned) throw new Error('你目前沒有這輛車');
      const token=Math.random().toString(36).slice(2,10),session={guildId:g,userId:u,assetId,category:null,pending:null};
      vehicleModSessions.set(token,session); setTimeout(()=>vehicleModSessions.delete(token),10*60*1000);
      await i.deferReply();
      const payload=includeVehicleModTutorial(await vehicleModPayload(g,u,assetId),g,u);
      return i.editReply({...payload,components:vehicleModComponents(token,session)});
    }
    if(['車庫','停機坪','碼頭'].includes(i.commandName)) {
      const isHangar=i.commandName==='停機坪',isMarina=i.commandName==='碼頭',selected=i.options.getString('展示');
      const categories=isHangar?['飛行器']:isMarina?['郵輪']:['汽車','機車'];
      const rows=assetBonusRows(g,u).filter(row=>categories.includes(assetCatalog[row.asset_id]?.category));
      if(selected) {
        const row=rows.find(entry=>entry.asset_id===selected);
        if(!row) throw new Error(`你尚未擁有這項${isHangar?'飛行器':isMarina?'船隻':'車輛'}`);
        const asset=assetCatalog[selected];
        const color=isHangar?0x00ACC1:isMarina?0x0277BD:0x3949AB;
        const place=isHangar?'🛬 停機坪展示':isMarina?'⚓ 碼頭展示':'🏎️ 車庫展示';
        const canModify=!isHangar&&!isMarina&&modifiableVehicleCategories.has(asset.category);
        const labels=canModify?vehicleModLabels(g,u,selected):null;
        const modText=labels?`\n\n🔧 **目前改裝**\n烤漆：${labels.paint}｜輪框：${labels.wheels}\n尾翼：${labels.spoiler}｜寬體：${labels.widebody}\n引擎：${labels.engine}｜懸吊：${labels.suspension}`:'';
        const embed=new EmbedBuilder().setColor(color).setTitle(`${place}｜${asset.name}`).setDescription(`持有數量：**${row.quantity}**\n稀有度：**${asset.rarity||'一般'}**\n資產價值：**${fmt(asset.price*row.quantity)}**\n\n${asset.description}\n\n🎲 永久增益：**${assetBuffLabel(selected,row.buff_id)}**\n${assetBuffDescription(selected,row.buff_id)}${modText}`);
        if(canModify) {
          await i.deferReply();
          const payload=await vehicleGaragePayload(embed,g,u,selected,asset);
          payload.components=[vehicleModOpenButton(u,selected)];
          return i.editReply(payload);
        }
        return i.reply(assetMediaPayload(embed,selected,asset));
      }
      const title=isHangar?'🛬 我的停機坪':isMarina?'⚓ 我的碼頭':'🏎️ 我的車庫';
      const empty=isHangar?'停機坪目前空空的，請到 `/資產商城` 選購。':isMarina?'碼頭目前沒有船隻，請到 `/資產商城` 選購。':'車庫目前空空的，請到 `/資產商城` 選購汽車或機車。';
      const totalValue=rows.reduce((sum,row)=>sum+assetCatalog[row.asset_id].price*row.quantity,0);
      const list=rows.length?rows.map(row=>{const asset=assetCatalog[row.asset_id];return `${asset.name} × **${row.quantity}**\n└ ${assetBuffLabel(row.asset_id,row.buff_id)}｜${assetBuffDescription(row.asset_id,row.buff_id)}`;}).join('\n\n'):empty;
      const bonuses=isHangar?`搶劫加成：**+${assetHeistBonus(g,u)}%**｜體力上限：**${staminaMax(g,u)}**`:isMarina?`商城折扣：**${Math.round(assetShopDiscount(g,u)*100)}%**｜賭場派彩：**×${assetCasinoBonus(g,u).toFixed(2)}**`:`搶劫加成：**+${assetHeistBonus(g,u)}%**｜工作倍率：**×${assetWorkBonus(g,u).toFixed(2)}**`;
      const color=isHangar?0x00ACC1:isMarina?0x0277BD:0x3949AB;
      return i.reply({embeds:[new EmbedBuilder().setColor(color).setTitle(title).setDescription(`${list}\n\n資產總值：**${fmt(totalValue)}**\n${bonuses}\n\n使用 \`/${i.commandName} 展示:\` 可查看單項完整資料${isHangar||isMarina?'。':'與圖片。'}`)]});
    }
    if(['資產交易','批量出售'].includes(i.commandName)) {
      const buyer=i.options.getUser('買家',true),price=i.options.getInteger('價格',true);
      const items=i.commandName==='批量出售'?selectedBatchAssets(i.options):[{
        assetId:i.options.getString('資產',true),quantity:i.options.getInteger('數量',true)
      }];
      if(items.some(({assetId})=>!Object.hasOwn(assetCatalog,assetId))) throw new Error('請從搜尋結果選擇資產');
      if(buyer.id===u||buyer.bot) throw new Error('請指定另一位真人玩家作為買家');
      validateBatchAssets(g,u,items,{transfer:true});
      const token=Math.random().toString(36).slice(2,10),offer={guildId:g,sellerId:u,buyerId:buyer.id,items,price};
      assetTradeOffers.set(token,offer); setTimeout(()=>assetTradeOffers.delete(token),5*60*1000);
      const row=new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`asset_trade_accept:${token}`).setLabel('接受並付款').setEmoji('✅').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`asset_trade_decline:${token}`).setLabel('拒絕交易').setEmoji('❌').setStyle(ButtonStyle.Danger)
      );
      return i.reply({content:`${buyer}`,embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('🤝 玩家資產交易邀請').setDescription(`賣家：${i.user}\n買家：${buyer}\n資產：\n${batchAssetDescription(items)}\n交易價格：**${fmt(price)}**\n\n買家接受時系統才會再次確認餘額與持有數量，並同步完成轉移。邀請 **5 分鐘**後失效。`)],components:[row]});
    }
    if(i.commandName==='黑市拍賣') {
      const action=i.options.getSubcommand();
      if(action==='刊登') {
        const assetId=i.options.getString('資產',true),quantity=i.options.getInteger('數量')??1;
        const minimumBid=i.options.getInteger('最低競標',true),reservePrice=i.options.getInteger('保留價',true);
        const auction=createBlackMarketAuction(g,u,assetId,quantity,minimumBid,reservePrice),asset=assetCatalog[assetId];
        return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0x4A235A).setTitle('🕶️ 匿名黑市拍賣已刊登').setDescription(`拍賣編號：**#${auction.id}**\n資產：**${asset.name} × ${auction.quantity}**\n公開最低競標：**${fmt(auction.minimum_bid)}**\n你的隱藏保留價：**${fmt(auction.reserve_price)}**\n結束時間：<t:${Math.ceil(auction.ends_at/1000)}:R>\n\n賣家、競標者、競標金額與保留價均不會向其他玩家公開；最後 **1 分鐘**內有新競標時，結束時間會延長 1 分鐘。成交後將收取 **10%** 手續費存入賭場寶庫。`)]});
      }
      if(action==='查看') {
        const auction=blackMarketAuctionById(i.options.getInteger('編號',true));
        if(!auction||auction.guild_id!==g||auction.status!=='active') throw new Error('找不到進行中的黑市拍賣');
        const asset=assetCatalog[auction.asset_id],buff=assetBuffs[auction.buff_id]||null;
        if(!asset) throw new Error('這項資產已不存在');
        const ownBid=db.prepare('SELECT amount FROM black_market_bids WHERE auction_id=? AND bidder_id=? AND refunded_at IS NULL').get(auction.id,u);
        const ownInfo=ownBid?`\n你的密封出價：**${fmt(ownBid.amount)}**（僅你可見）`:'';
        const ownerInfo=auction.seller_id===u?`\n你的隱藏保留價：**${fmt(auction.reserve_price)}**（僅你可見）`:'';
        const embed=new EmbedBuilder().setColor(0x4A235A).setTitle(`🕶️ 黑市拍賣 #${auction.id}｜${asset.name}`).setDescription(`分類：**${asset.category}**\n稀有度：**${asset.rarity||'一般'}**\n數量：**${auction.quantity}**\n公開最低競標：**${fmt(auction.minimum_bid)}**\n目前密封出價：**${auction.bid_count} 筆**\n結束時間：<t:${Math.ceil(auction.ends_at/1000)}:R>\n${buff?`\n🎲 資產增益：**${buff.name}**\n${buff.description}\n`:''}\n🕵️ 賣家、出價者、最高出價及保留價一律匿名；出價只會在結算時比較。${ownInfo}${ownerInfo}`);
        return i.reply(assetMediaPayload(embed,auction.asset_id,asset));
      }
      if(action==='競標') {
        const auction=placeBlackMarketBid(g,u,i.options.getInteger('編號',true),i.options.getInteger('金額',true));
        return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('🔒 密封出價已保管').setDescription(`黑市拍賣：**#${auction.id}**\n你的密封出價：**${fmt(auction.amount)}**\n結束時間：<t:${Math.ceil(auction.endsAt/1000)}:R>${auction.extended?'\n\n⏱️ 此次競標進入最後 1 分鐘，結束時間已延長 1 分鐘。':''}\n\n其他玩家與賣家都不會看到你的金額。若未得標或未達保留價，金幣會自動全額退回。`)]});
      }
      if(action==='取消') {
        const auction=cancelBlackMarketAuction(g,u,i.options.getInteger('編號',true)),asset=assetCatalog[auction.asset_id];
        return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0x78909C).setTitle('🕶️ 黑市拍賣已取消').setDescription(`拍賣 #${auction.id} 的 **${asset?.name||auction.asset_id} × ${auction.quantity}** 已退回你的資產。\n\n只有尚未收到密封出價的刊登可以取消。`)]});
      }
      const sales=db.prepare("SELECT * FROM black_market_auctions WHERE guild_id=? AND seller_id=? ORDER BY id DESC LIMIT 10").all(g,u);
      const bids=db.prepare(`SELECT a.id,a.asset_id,a.quantity,a.status,a.ends_at,b.amount
        FROM black_market_bids b JOIN black_market_auctions a ON a.id=b.auction_id
        WHERE a.guild_id=? AND b.bidder_id=? ORDER BY b.id DESC LIMIT 10`).all(g,u);
      const saleText=sales.length?sales.map(auction=>`**#${auction.id}**｜${assetCatalog[auction.asset_id]?.name||auction.asset_id} ×${auction.quantity}\n狀態：${auction.status==='active'?'進行中':auction.status==='completed'?'已成交':auction.status==='expired'?'流標退回':'已取消'}｜保留價：${fmt(auction.reserve_price)}${auction.status==='active'?`｜<t:${Math.ceil(auction.ends_at/1000)}:R>`:''}`).join('\n\n'):'尚未刊登黑市拍賣。';
      const bidText=bids.length?bids.map(bid=>`**#${bid.id}**｜${assetCatalog[bid.asset_id]?.name||bid.asset_id} ×${bid.quantity}\n你的密封出價：${fmt(bid.amount)}｜${bid.status==='active'?'競標中（不公開）':bid.status==='completed'?'已結算':'已結束／已退回'}`).join('\n\n'):'尚未送出密封出價。';
      return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0x4A235A).setTitle('🕶️ 我的黑市紀錄').addFields(
        {name:'匿名刊登',value:saleText.slice(0,1024)},
        {name:'我的密封出價',value:bidText.slice(0,1024)}
      ).setFooter({text:'此面板只會向你顯示；公開頁面不會洩漏身分或出價。'})]});
    }
    if(i.commandName==='回收廠') {
      const assetId=i.options.getString('載具',true),quantity=i.options.getInteger('數量')??1,asset=assetCatalog[assetId];
      if(!asset||!vehicleAssetCategories.has(asset.category)) throw new Error('請從搜尋建議中選擇自己持有的汽車、機車、飛行器或郵輪');
      const owned=assetQuantity(g,u,assetId);
      if(owned<quantity) throw new Error(`持有數量不足，目前只有 ${owned}`);
      const token=Math.random().toString(36).slice(2,10),reward=vehicleRecycleValue(assetId,quantity);
      vehicleRecycleOffers.set(token,{guildId:g,userId:u,assetId,quantity,processing:false});
      setTimeout(()=>vehicleRecycleOffers.delete(token),5*60*1000);
      const row=new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`vehicle_recycle_confirm:${token}`).setLabel('確認壓成廢鐵').setEmoji('🏭').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`vehicle_recycle_cancel:${token}`).setLabel('取消回收').setEmoji('❌').setStyle(ButtonStyle.Secondary)
      );
      const embed=new EmbedBuilder().setColor(0xF5B942).setTitle('♻️ 回收廠估價單').setDescription(`載具：**${asset.name}**\n分類：**${asset.category}**\n持有數量：**${owned}**\n本次回收：**${quantity}**\n商城原價：**${fmt(asset.price)}／輛**\n回收比例：**30%**\n預計返還：**${fmt(reward)}**\n\n⚠️ 確認後載具將永久移除且無法復原；改裝費不列入回收價。若回收最後一輛，同款載具增益與改裝資料也會一併移除。`);
      return i.reply({...assetMediaPayload(embed,assetId,asset),components:[row]});
    }
    if(i.commandName==='賞金獵人') {
      const action=i.options.getSubcommand();
      if(action==='通緝榜') {
        const profiles=db.prepare('SELECT * FROM wanted_profiles WHERE guild_id=? AND wanted_score>0 AND bounty_amount>0 ORDER BY bounty_amount DESC,wanted_score DESC LIMIT 15').all(g);
        const list=profiles.length?profiles.map((profile,index)=>`**${index+1}.** <@${profile.user_id}>｜${wantedRank(profile.wanted_score)}\n通緝值：**${profile.wanted_score}/${WANTED_MAX_SCORE}**｜警方懸賞：**${fmt(profile.bounty_amount)}**`).join('\n\n'):'目前沒有可追捕的通緝犯。';
        return i.reply({embeds:[new EmbedBuilder().setColor(0x1E88E5).setTitle('🚓 警方通緝／賞金懸賞').setDescription(`${list}\n\n使用 \`/賞金獵人 追捕\`，選擇自己持有且有彈藥的武器接取任務。成功會沒收目標現有金幣中的懸賞額並使其入獄 3 分鐘；每位獵人每 10 分鐘可執行一次。`)]});
      }
      if(action==='我的狀態') {
        const profile=wantedProfile(g,u),cooldown=bountyHuntCooldownRemaining(g,u);
        return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0x1E88E5).setTitle('🪪 我的警方檔案').setDescription(`通緝身分：**${profile.wanted_score?wantedRank(profile.wanted_score):'✅ 無通緝紀錄'}**\n通緝值：**${profile.wanted_score}/${WANTED_MAX_SCORE}**\n目前懸賞：**${fmt(profile.bounty_amount)}**\n追捕任務：**${cooldown?jailText(cooldown)+' 後可再接取':'可以接取'}**\n可用武器：**${bountyHunterWeapons(g,u).length} 把**（需同時持有武器與對應通用子彈）`)]});
      }
      if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前被拘留或住院，無法接取警方追捕任務');
      const target=i.options.getUser('目標',true);
      if(target.bot) throw new Error('不能對機器人發布警方追捕任務');
      const result=executeBountyHunt(g,u,target.id,i.options.getString('武器',true));
      const outcome=result.success
        ? `你成功追捕 <@${target.id}>，沒收並領取 **${fmt(result.payout)}** 警方懸賞；目標已被拘留 **3 分鐘**。`
        : `你錯失 <@${target.id}> 的行蹤，對方仍維持通緝狀態。`;
      return i.reply({embeds:[new EmbedBuilder().setColor(result.success?0x35C46A:0xD94A4A).setTitle(result.success?'🎯 賞金追捕成功':'💨 賞金追捕失敗').setDescription(`${outcome}\n\n使用武器：**${result.weapon.name}**\n本次成功率：**${result.chance}%**\n已消耗：**${assetCatalog[result.weapon.ammoId]?.name||'通用子彈'} ×1**｜剩餘 **${result.ammoAfter}**\n${result.success&&result.payout<result.profile.bounty_amount?`\n⚠️ 目標現有金幣不足，實際僅沒收 ${fmt(result.payout)}。`:''}\n\n下一次追捕任務可於 <t:${Math.ceil((Date.now()+BOUNTY_HUNT_COOLDOWN_MS)/1000)}:R> 接取。`)]});
    }
    if(i.commandName==='小遊戲') {
      return i.reply({embeds:[miniGameLauncherEmbed()],components:[miniGameMenuRow(u)]});
    }
    if(i.commandName==='打靶') {
      const remaining=targetShootingCooldownRemaining(g,u);
      if(remaining>0) throw new Error(`靶場訓練冷卻中，還要 ${targetShootingCooldownText(remaining)}`);
      const session=createTargetShootingSession(g,u);
      return i.reply({embeds:[targetShootingEmbed(session)],components:targetShootingRows(session)});
    }
    if (i.commandName==='玩法') {
      return i.reply({ephemeral:true,...casinoHubPayload(g,u)});
    }
    if (i.commandName==='隊伍') {
      const action=i.options.getSubcommand(),team=getTeam(g,u);
      if(action==='建立') {
        if(team) throw new Error('你已經在一支隊伍中');
        const teamName=normalizeTeamName(i.options.getString('名稱'));
        const result=db.prepare('INSERT INTO teams(guild_id,leader_id,name) VALUES(?,?,?)').run(g,u,teamName);
        db.prepare('INSERT INTO team_members(guild_id,user_id,team_id) VALUES(?,?,?)').run(g,u,Number(result.lastInsertRowid));
        return i.reply(`✅ ${i.user} 已建立 **${teamName||`未命名隊伍 #${Number(result.lastInsertRowid)}`}**。使用 \`/隊伍 邀請\` 招募最多 7 位隊友。`);
      }
      if(!team) throw new Error('你目前沒有隊伍，請先使用 /隊伍 建立');
      if(action==='查看') return i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle(`👥 ${teamDisplayName(team)}`).setDescription(`隊長：<@${team.leader_id}>\n成員（${team.members.length}/8）：\n${team.members.map(id=>`• <@${id}>`).join('\n')}`)]});
      if(action==='邀請') {
        if(team.leader_id!==u) throw new Error('只有隊長可以邀請成員');
        if(team.members.length>=8) throw new Error('隊伍已滿（最多 8 人）');
        const target=i.options.getUser('玩家',true);
        if(target.bot||target.id===u) throw new Error('不能邀請自己或機器人');
        if(getTeam(g,target.id)) throw new Error('該玩家已經在其他隊伍中');
        const token=Math.random().toString(36).slice(2,10);
        teamInvites.set(token,{teamId:team.id,userId:target.id}); setTimeout(()=>teamInvites.delete(token),5*60*1000);
        const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`team_join:${token}`).setLabel('加入隊伍').setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId(`team_decline:${token}`).setLabel('拒絕').setStyle(ButtonStyle.Secondary));
        return i.reply({content:`${target}`,embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle('👥 搶銀行隊伍邀請').setDescription(`${i.user} 邀請你加入 **${teamDisplayName(team)}**。邀請 5 分鐘後失效。`)],components:[row]});
      }
      if(action==='解散') {
        if(team.leader_id!==u) throw new Error('只有隊長可以解散隊伍');
        db.prepare('DELETE FROM team_members WHERE guild_id=? AND team_id=?').run(g,team.id); db.prepare('DELETE FROM teams WHERE guild_id=? AND id=?').run(g,team.id);
        return i.reply('✅ 隊伍已解散。');
      }
      if(team.leader_id===u) throw new Error('隊長不能直接離開，請先解散隊伍');
      db.prepare('DELETE FROM team_members WHERE guild_id=? AND user_id=?').run(g,u);
      return i.reply('✅ 你已離開隊伍。');
    }
    if (i.commandName==='賭場寶庫') {
      const current=casinoVaultBalance(g),loot=Math.floor(current*CASINO_VAULT_LOOT_RATE),open=taipeiWeekday()===0;
      return i.reply({embeds:[new EmbedBuilder().setColor(0xD4AF37).setTitle('🎰 賭場中央寶庫').setDescription(`玩家在系統內購買商品、醫療、槍枝、房產與其他系統消費的金幣都會累積於此。\n\n目前寶庫：**${fmt(current)}**\n週日可搶金額（${Math.round(CASINO_VAULT_LOOT_RATE*100)}%）：**${fmt(loot)}**\n強化保全：**基礎成功率 2%｜最終上限 ${CASINO_VAULT_MAX_SUCCESS_RATE}%｜額外逃脫壓力 -${CASINO_SECURITY_ESCAPE_PENALTY}%**\n開放狀態：**${open?'🟢 今日開放':'🔒 每週日開放'}**`)]});
    }
    if (i.commandName==='銀行情報') {
      db.prepare('INSERT INTO announcement_channels(guild_id,channel_id) VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET channel_id=excluded.channel_id').run(g,i.channelId);
      const today=hotBankFor(0),tomorrow=hotBankFor(1);
      return i.reply({embeds:[new EmbedBuilder().setColor(0xD4AF37).setTitle('📰 銀行大量入金情報').setDescription(`今日：**${heistBanks[today.id].name}**（成功獎池 ×2）\n明日：**${heistBanks[tomorrow.id].name}**（成功獎池 ×2）\n\n每天台北時間 12:00 更新明日情報，並公告到此頻道。`)]});
    }
    if (i.commandName==='團隊搶銀行') {
      const team=getTeam(g,u); if(!team) throw new Error('請先建立或加入隊伍');
      if(team.leader_id!==u) throw new Error('只有隊長可以發起團隊搶銀行');
      if([...activeHeists.values()].some(h=>h.guildId===g&&h.teamId===team.id)) throw new Error('隊伍已有進行中的搶劫計畫');
      const bankId=i.options.getString('銀行',true),bank=heistBanks[bankId],mapId=i.options.getString('地圖',true),map=heistMaps[mapId];
      if(!bank||!map) throw new Error('找不到這個搶劫目標或地圖');
      const minimumMembers=heistMinimumMembers(bank),robberStaminaCost=heistRobberStaminaCost(bank),prepFeePerMember=heistPreparationFee(bank);
      if(team.members.length<minimumMembers) throw new Error(`${bank.name} 至少需要 ${minimumMembers} 名劫匪`);
      if(bank.sundayOnly&&taipeiWeekday()!==0) throw new Error('賭場中央寶庫僅於每週日（台北時間）開放搶劫');
      const projectedPool=heistBasePool(g,bankId);
      if(bank.sundayOnly&&projectedPool<=0) throw new Error('賭場寶庫目前沒有可搶的金幣');
      for(const memberId of team.members) {
        if(jailRemaining(g,memberId)||hospitalRemaining(g,memberId)) throw new Error(`<@${memberId}> 目前無法行動`);
        if(stamina(g,memberId)<staminaCost(g,memberId,robberStaminaCost)) throw new Error(`<@${memberId}> 體力不足 ${staminaCost(g,memberId,robberStaminaCost)}`);
      }
      const prepFeeTotal=chargeTeamHeistPreparation(g,team.members,prepFeePerMember);
      db.prepare('INSERT INTO announcement_channels(guild_id,channel_id) VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET channel_id=excluded.channel_id').run(g,i.channelId);
      const heatLevel=teamHeistHeat(g,team.members);
      const token=Math.random().toString(36).slice(2,10),heist={guildId:g,channelId:i.channelId,teamId:team.id,teamName:teamDisplayName(team),leaderId:u,bankId,mapId,vaultId:randomHeistVaultId(bankId,mapId),museumScene:bankId==='central_museum'?randomMuseumScene():null,vaultScouted:false,scoutFocus:null,heatLevel,lootChoice:null,members:team.members,ready:new Set(),informantChoices:new Map(),informants:new Set(),weapons:new Map(),tacticalItems:new Map(),police:new Set(),policeWeapons:new Map(),policeActions:new Map(),policeTactics:new Map(),policeVehicles:new Map(),factionDeadline:Date.now()+60_000,factionLocked:false,lobbyClosed:false,vehicleId:null,scheme:null,plan:null,policeStrategy:null,casinoSecurityRequired:bankId==='casino_vault'&&taipeiWeekday()===0,securityHp:null,securityRounds:0,securityDefeated:false,prepFeePerMember,prepFeeTotal,robberStaminaCost,ammunitionConsumed:false,ammoConsumed:0};
      activeHeists.set(token,heist); setTimeout(()=>activeHeists.delete(token),15*60*1000);
      setTimeout(async()=>{
        const current=activeHeists.get(token);
        if(!current||current.lobbyClosed||current.factionLocked) return;
        const defaulted=current.members.filter(id=>!current.informantChoices.has(id));
        defaulted.forEach(id=>current.informantChoices.set(id,false));
        current.factionLocked=true;
        if(!defaulted.length) return;
        try {
          const channel=await client.channels.fetch(current.channelId);
          if(channel?.isTextBased()) await channel.send({content:`⏰ **線人選擇時間已結束**\n以下成員超過一分鐘未選擇，已自動歸入搶匪陣營：${heistMentionList(defaulted)}\n\n完成槍枝與準備後，請再次點擊「完成事前準備」。`,allowedMentions:{parse:[]}});
        } catch(error) { console.error('發送搶劫陣營逾時通知失敗：',error); }
      },60_000);
      const vehicleBonus=selectedHeistVehicleBonus(heist),petHeistBonus=teamPetHeistBonus(heist),hideoutBonus=hideoutHeistChanceBonus(g,u),hideoutLootBonus=hideoutLootMultiplier(g,u);
      const npcPolicePressure=heistNpcPolicePressure(heist);
      const initialSuccessCap=heistSuccessRateCap(bank,TEAM_HEIST_SUCCESS_RATE_CAP+weeklyHeistBonus()+vehicleBonus+petHeistBonus+hideoutBonus);
      const initialSecurityPenalty=bank.sundayOnly?CASINO_SECURITY_ESCAPE_PENALTY:0;
      const initialChance=Math.min(initialSuccessCap,Math.max(1,bank.baseChance+(team.members.length-1)*TEAM_HEIST_MEMBER_CHANCE_BONUS+weeklyHeistBonus()+vehicleBonus+petHeistBonus+hideoutBonus+map.chance-npcPolicePressure-initialSecurityPenalty-heatLevel*HEIST_HEAT_CHANCE_PENALTY));
      const projectedLoot=Math.floor((bank.sundayOnly?projectedPool:bank.reward*map.rewardMultiplier*(heistIsHot(bankId)?2:1))*hideoutLootBonus*heistHeatLootMultiplier(heatLevel));
      const projectedTotal=teamHeistTotalPayout(projectedLoot,team.members.length);
      const poolText=bank.sundayOnly
        ? `${fmt(projectedTotal)}（含寶庫 ${Math.round(CASINO_VAULT_LOOT_RATE*100)}% 與團隊獎勵；成功時依當下餘額結算）`
        : `${fmt(projectedTotal)}（已含團隊獎勵，金庫內容倍率尚待偵查）`;
      const highStakeWarning=bank.highStake?`\n\n💀 **高額行動**：至少 ${minimumMembers} 人｜最終成功率上限 **${bank.successCap}%**｜失敗基礎刑期 **${bank.jailMinutes} 分鐘**。\n${bank.description}`:'';
      const embed=new EmbedBuilder().setColor(bank.highStake?0x8B0000:0x607D8B).setTitle(bank.highStake?'💀 高額搶劫｜事前準備':'🧰 8v8 警匪搶劫｜事前準備').setDescription(`目標：**${bank.name}**\n地圖：**${map.name}**\n${map.scene}\n預估基礎獎池：${poolText}\n金庫情報：**尚未偵查**\n劫匪人數：${team.members.length}/8\n警方人數：等待玩家加入（上限 8）\nNPC 基礎警力：**-${npcPolicePressure}%**\n逃跑載具：**${selectedHeistVehicleName(heist)}**\n載具增益：**+${vehicleBonus}%**\n隊長藏身處：**成功率 +${hideoutBonus}%｜戰利品 +${((hideoutLootBonus-1)*100).toFixed(0)}%**\n地圖成功率：**${map.chance>=0?'+':''}${map.chance}%**\n目前成功率：**${initialChance}%**${heist.casinoSecurityRequired?`\n\n🛡️ **強化賭場保全啟用**：重裝保全耐久提升，突破後仍承受 **-${CASINO_SECURITY_ESCAPE_PENALTY}%** 逃脫壓力；最終成功率最高 **${CASINO_VAULT_MAX_SUCCESS_RATE}%**。`:''}${highStakeWarning}\n\n💸 入場準備費：每名劫匪 **${fmt(prepFeePerMember)}**，合計 **${fmt(prepFeeTotal)}** 已直接銷毀。\n🔫 槍枝必須先在資產商城購買並永久持有；每次行動消耗對應彈藥箱 ×1，武器本身不會消失。\n🧨 戰術耗材只能在本次準備畫面用金幣選購；每類全隊限購 1 次，任務結束自動作廢，平時商城不販售。\n\n**劫匪必須完成三件事**\n1. 在一分鐘內回覆是否接受警方的秘密線人邀請；逾時會自動成為搶匪\n2. 從選單選擇自己持有且備有彈藥的槍枝\n3. 點擊「完成事前準備」\n\n🚘 隊長可用載具選單從自己的車庫指定逃跑載具；未選擇時使用預設接應車。\n🔎 可在行動開始前點擊「偵查金庫內容」，查看本次固定的戰利品與收益倍率。\n\n**警方玩法**\n1. 點擊「加入警方阻止搶劫」\n2. 選擇自己持有且備有彈藥的槍枝\n3. 選擇「正面對抗劫匪」（+4%）或「呼叫增援」（+5%）\n4. 點擊「警方部署」，秘密選擇戰術與追捕載具\n5. 追捕載具會依逃跑路線提供不同壓制，團隊載具壓制最高 10%\n\n警方勝利時每人保底 **${fmt(TEAM_HEIST_POLICE_BASE_REWARD)}**，另平分目標獎池 **${(TEAM_HEIST_POLICE_POOL_RATE*100).toFixed(0)}%**。\n隊長可查看誰尚未完成準備，但不會看見線人、警方戰術與載具部署內容。\n劫匪消耗 ${robberStaminaCost} 體力，警方消耗 10 體力。`);
      embed.setDescription(embed.data.description.replace('預估基礎獎池：','預估總獎池：'));
      embed.setDescription(embed.data.description.replace('選擇「正面對抗劫匪」（+4%）或「呼叫增援」（+5%）',`選擇「正面對抗劫匪」（+${TEAM_HEIST_POLICE_CONFRONT_PRESSURE}%）或「呼叫增援」（+${TEAM_HEIST_POLICE_REINFORCE_PRESSURE}%）`));
      embed.setDescription(embed.data.description.replace('🔎 可在行動開始前點擊「偵查金庫內容」，查看本次固定的戰利品與收益倍率。','🔎 可在行動開始前選擇追查金庫貨單或竊聽警方電台；情報只會提供範圍與趨勢，不會給出完整答案。'));
      embed.addFields(
        {name:'🤝 每人團隊獎勵',value:fmt(teamHeistRewardPerMember(team.members.length)),inline:true},
        {name:'🐦 同行寵物加成',value:`+${petHeistBonus.toFixed(1)}%（全隊上限 10%）`,inline:true},
        {name:'🔥 搶劫熱度',value:`${heatLevel}/${HEIST_HEAT_MAX}｜成功率 -${heatLevel*HEIST_HEAT_CHANCE_PENALTY}%｜普通戰利品 +${(heatLevel*HEIST_HEAT_LOOT_BONUS*100).toFixed(0)}%`,inline:false},
        {name:'👥 隊伍',value:teamDisplayName(team),inline:false}
      );
      return i.reply({...heistScenePayload(embed,heist.museumScene||'planning'),components:heistLobbyRows(token,heist)});
    }
    if (i.commandName==='決鬥') {
      const opponent=i.options.getUser('對手',true),bet=resolveBet(i,g,u);
      if(opponent.id===u) throw new Error('不能向自己發起決鬥');
      if(opponent.bot) throw new Error('不能向機器人發起決鬥');
      validBet(g,u,bet);
      if(jailRemaining(g,u)) throw new Error('你正在迷子的小黑屋，無法發起決鬥');
      if(hospitalRemaining(g,u)) throw new Error('你正被困在醫院，無法發起決鬥');
      if(stamina(g,u)<10) throw new Error('發起決鬥至少需要 10 點體力');
      const token=Math.random().toString(36).slice(2,10);
      duelChallenges.set(token,{challengerId:u,opponentId:opponent.id,bet,weapon:null});
      setTimeout(()=>duelChallenges.delete(token),5*60*1000);
      const row=new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`duel_weapon:${token}:revolver`).setLabel('左輪手槍').setEmoji('🔫').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`duel_weapon:${token}:shotgun`).setLabel('霰彈槍').setEmoji('💥').setStyle(ButtonStyle.Danger)
      );
      const attachment=new AttachmentBuilder(duelModeImage,{name:'duel_mode.png'});
      return i.reply({embeds:[new EmbedBuilder().setColor(0xD4AF37).setTitle('⚔️ 選擇決鬥武器').setDescription(`${i.user}，請使用圖片下方按鈕選擇本場模式。\n對手：${opponent}\n雙方下注：${fmt(bet)}\n\n選擇完成後才會通知對手。`).setImage('attachment://duel_mode.png')],files:[attachment],components:[row]});
    }
    if(i.commandName==='麻將') {
      const url=ACTIVITY_PUBLIC_URL ? `${ACTIVITY_PUBLIC_URL}/mahjong` : '';
      if(!url) return i.reply({content:'⚠️ 網頁麻將入口尚未設定，請稍後再試。',ephemeral:true});
      const embed=new EmbedBuilder()
        .setColor(0x2E7D32)
        .setTitle('🀄 網頁版台式 16 張麻將')
        .setDescription('採用 **8 台起胡** 規則。可單人對戰電腦，或建立多人房並分享房號。');
      const row=new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel('開啟麻將牌桌').setEmoji('🀄').setStyle(ButtonStyle.Link).setURL(url)
      );
      return i.reply({embeds:[embed],components:[row],ephemeral:true});

      if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前無法進行麻將');
      const mode=i.options.getString('模式',true),bet=i.options.getInteger('下注',true); validBet(g,u,bet);
      if(stamina(g,u)<staminaCost(g,u,10)) throw new Error(`麻將需要 ${staminaCost(g,u,10)} 點體力`);
      if(mode==='multi') {
        const token=Math.random().toString(36).slice(2,10),room={state:'lobby',ownerId:u,players:[u],bet};
        mahjongRooms.set(token,room); setTimeout(()=>{if(mahjongRooms.get(token)===room&&room.state==='lobby') mahjongRooms.delete(token);},10*60*1000);
        return i.reply({embeds:[new EmbedBuilder().setColor(0x2E7D32).setTitle('🀄 台式 16 張麻將牌桌').setDescription(`${i.user} 已經開桌！\n每位下注：**${fmt(bet)}**\n人數：**1/4**\n\n其他玩家點擊「加入牌桌」，2～4 人即可由開桌玩家開始；不足四個座位會補入電腦。採用莊家 17 張先出、其餘 16 張摸打一輪，並支援吃、碰、槓、胡與補花。`)],components:[mahjongRoomRow(token)]});
      }
      consumeStamina(g,u,10); changeBalance(g,u,-bet,'bet',u,'單人麻將下注');
      const token=Math.random().toString(36).slice(2,10),game=createMahjongGame(g,u,[u],bet,'solo');
      mahjongRooms.set(token,game);
      setTimeout(()=>{if(mahjongRooms.get(token)===game&&['discard','claim'].includes(game.state)) mahjongRooms.delete(token);},30*60*1000);
      return i.reply({embeds:[mahjongGameEmbed(game,'你是莊家，持 17 張牌先出。其餘三家由電腦補位；打出後可等待其他家吃、碰、槓、胡，或點「全員過」讓下一家摸牌。')],components:mahjongGameRows(token,game)});
    }
    if (routedCommand==='購買') {
      const itemId=i.options.getString('商品',true), quantity=i.options.getInteger('數量')??1, item=shopItems[itemId];
      const eventDiscount=(effectActive(g,u,'shop_sale_until')||taipeiWeekday()===5)?0.8:1;
      const paid=Math.ceil(item.price*quantity*Math.max(0.5,eventDiscount-assetShopDiscount(g,u)));
      const next=buyItem(g,u,itemId,quantity);
      const embed=new EmbedBuilder().setColor(0x35C46A).setTitle('🛍️ 購買成功').setDescription(`${item.name} × **${quantity}**\n支付：${fmt(paid)}${paid<item.price*quantity?'（特價）':''}\n金庫：${fmt(next)}\n\n商品已放入背包，使用 \`/補給 使用\` 即可恢復體力。`);
      return i.reply(shopItemMediaPayload(embed,itemId,item));
    }
    if (routedCommand==='使用') {
      const itemId=i.options.getString('商品',true), quantity=i.options.getInteger('數量',true), item=shopItems[itemId];
      const result=useItem(g,u,itemId,quantity);
      const description=result.special?`**「${result.special}」**\n\n當日體力上限提升至 **${result.max}**。\n目前體力：**${result.stamina}/${result.max}**`:`恢復 **${result.restored}** 點體力\n目前體力：**${result.stamina}/${result.max}**`;
      const embed=new EmbedBuilder().setColor(0x35C46A).setTitle(`${item.name} 使用成功`).setDescription(description);
      return i.reply(shopItemMediaPayload(embed,itemId,item));
    }
    if (routedCommand==='每日') {
      const key=`${g}:${u}`, now=Date.now(), last=daily.get(key)||0, wait=86400000-(now-last);
      if(wait>0) throw new Error(`距離下次領取還有 ${Math.ceil(wait/3600000)} 小時`);
      const reward=taipeiWeekday()===0?1000:500,before=balance(g,u);
      daily.set(key,now); const next=changeBalance(g,u,reward,'daily',u,'每日獎勵');
      return i.reply(`🎁 已領取 ${fmt(next-before)}${reward===1000?'（週日雙倍）':''}，目前餘額 ${fmt(next)}`);
    }
    if(i.commandName==='造型後台') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以開啟造型後台');
      const url=appearanceAdminActivityUrl(g,u);
      if(!url) throw new Error('角色造型後台尚未完成設定，請稍後再試');
      return i.reply({ephemeral:true,embeds:[new EmbedBuilder().setColor(0xB26DFF).setTitle('🛡️ 角色造型管理後台').setDescription('可為六名既有角色上傳完整 PNG、JPG 或 WebP 造型圖，並控制每款造型是否對玩家開放。').addFields(
        {name:'圖片規格',value:'單張上限 8 MB；建議透明背景 PNG、直式全身構圖。'},
        {name:'權限安全',value:'連結綁定你的 Discord 帳號與伺服器管理員權限，15 分鐘後失效。'}
      )],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('開啟管理後台').setEmoji('🛡️').setStyle(ButtonStyle.Link).setURL(url))]});
    }
    if(i.commandName==='搶劫公告頻道') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以設定搶劫公告頻道');
      const channel=i.options.getChannel('頻道',true);
      if(!channel.isTextBased() || typeof channel.send!=='function') throw new Error('請選擇可發送訊息的文字或公告頻道');
      const botMember=i.guild.members.me,permissions=botMember?channel.permissionsFor(botMember):null;
      const requiredPermissions=[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.EmbedLinks];
      if(!permissions?.has(requiredPermissions)) throw new Error('機器人在該頻道缺少「查看頻道、傳送訊息或嵌入連結」權限，請先調整頻道權限');
      try {
        await channel.send({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle('✅ 搶劫公告頻道設定成功').setDescription('這是一則權限測試訊息。之後單人與團隊搶劫成功，以及每週日 12:00～22:00 每兩小時的賭場寶庫情報，都會在此發布公告。').setTimestamp()]});
      } catch(e) {
        throw new Error(`無法在該頻道發送測試公告：${e.message}`);
      }
      db.prepare('INSERT INTO heist_announcement_channels(guild_id,channel_id) VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET channel_id=excluded.channel_id').run(g,channel.id);
      return i.reply({content:`✅ 搶劫公告已設定在 ${channel}。\n單人與團隊搶劫成功，以及週日賭場寶庫即時情報，都會自動發布公告。`,ephemeral:true});
    }
    if(i.commandName==='單人搶劫機率') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以設定單人搶劫機率');
      const chance=i.options.getInteger('機率',true);
      db.prepare('INSERT INTO solo_heist_settings(guild_id,base_chance) VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET base_chance=excluded.base_chance').run(g,chance);
      return i.reply({content:`✅ 單人搶銀行的基礎成功率已設定為 **${chance}%**。\n每週、載具及逃脫事件增減仍會套用，最終機率限制為 1%～100%。`,ephemeral:true});
    }
    if(i.commandName==='稱號設定') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以設定稱號');
      const target=i.options.getUser('玩家',true),title=i.options.getString('稱號',true);
      if(title==='clear') {
        db.prepare('DELETE FROM player_profiles WHERE guild_id=? AND user_id=?').run(g,target.id);
        return i.reply(`✅ 已清除 ${target} 的特殊稱號。`);
      }
      if(!profileTitles[title]) throw new Error('未知的特殊稱號');
      db.prepare('INSERT INTO player_profiles(guild_id,user_id,title) VALUES(?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET title=excluded.title,updated_at=CURRENT_TIMESTAMP').run(g,target.id,title);
      return i.reply(`✅ 已將 ${target} 的特殊稱號設定為 **${profileTitles[title]}**。`);
    }
    if(i.commandName==='批量刪除資產') {
      if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以使用');
      const target=i.options.getUser('玩家',true),reason=i.options.getString('原因',true).trim(),items=selectedBatchAssets(i.options);
      if(!reason) throw new Error('請填寫刪除原因');
      validateBatchAssets(g,target.id,items);
      const token=randomUUID(),offer={guildId:g,targetId:target.id,actorId:u,items,reason};
      batchAssetRemovalOffers.set(token,offer);
      setTimeout(()=>batchAssetRemovalOffers.delete(token),5*60*1000).unref();
      const row=new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`batch_asset_remove:${token}:confirm`).setLabel('確認刪除').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`batch_asset_remove:${token}:cancel`).setLabel('取消').setStyle(ButtonStyle.Secondary)
      );
      return i.reply({content:`確認刪除 <@${target.id}> 的以下資產？\n${batchAssetDescription(items)}\n原因：${reason}\n此確認在 5 分鐘後失效。`,components:[row],ephemeral:true,allowedMentions:{parse:[]}});
    }
    if(i.commandName==='資產調整') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以使用');
      const target=i.options.getUser('玩家',true),action=i.options.getString('操作',true),assetId=i.options.getString('資產',true);
      const quantity=i.options.getInteger('數量',true),reason=i.options.getString('原因',true);
      if(!['grant','remove'].includes(action)) throw new Error('未知的資產調整操作');
      const result=adminAdjustAsset(g,target.id,assetId,quantity,action,u,reason),buff=result.buffId?assetBuffs[result.buffId]:null;
      const embed=new EmbedBuilder().setColor(action==='grant'?0x35C46A:0xD94A4A)
        .setTitle(action==='grant'?'✅ 管理員已給予資產':'🗑️ 管理員已刪除資產')
        .setDescription(`玩家：${target}\n資產：**${result.asset.name}**\n調整數量：**${quantity}**\n調整後持有：**${result.remaining}**\n${buff?`資產增益：**${assetBuffLabel(assetId,result.buffId)}**\n${assetBuffDescription(assetId,result.buffId)}\n`:''}原因：${reason}\n\n操作已寫入帳務紀錄。`);
      return i.reply({embeds:[embed],ephemeral:true});
    }
    if (i.commandName==='金幣調整') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以使用');
      const target=i.options.getUser('玩家',true), amount=i.options.getInteger('數量',true), reason=i.options.getString('原因',true);
      if(amount===0) throw new Error('調整數量不能為 0');
      const next=changeBalance(g,target.id,amount,'admin_adjust',u,reason);
      return i.reply(`✅ 已為 ${target} ${amount>0?'增加':'扣除'} ${fmt(Math.abs(amount))}；餘額 ${fmt(next)}\n原因：${reason}`);
    }
    if(i.commandName==='管理員入金') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以使用');
      const amount=i.options.getInteger('數量',true),reason=i.options.getString('原因',true).trim();
      if(amount<=0) throw new Error('入金數量必須大於 0');
      if(!reason) throw new Error('請填寫本次入金原因');
      const before=casinoVaultBalance(g);
      const next=changeCasinoVault(g,amount,'admin_deposit',u,reason);
      const embed=new EmbedBuilder().setColor(0x35C46A).setTitle('🏦 管理員入金完成')
        .setDescription(`已由管理員 <@${u}> 手動分配金幣至賭場中央寶庫。\n\n本次入金：**${fmt(amount)}**\n入金前餘額：**${fmt(before)}**\n入金後餘額：**${fmt(next)}**\n原因：${reason}\n\n此筆操作已寫入賭場寶庫帳務紀錄。`)
        .setTimestamp();
      return i.reply({embeds:[embed],ephemeral:true});
    }
    if (i.commandName==='帳務紀錄') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以使用');
      const target=i.options.getUser('玩家',true);
      const rows=db.prepare('SELECT * FROM ledger WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 10').all(g,target.id);
      const body=rows.length?rows.map(r=>`#${r.id} ${r.delta>=0?'+':''}${r.delta} → ${r.balance_after}｜${r.kind}｜${r.reason||'-'}｜${r.created_at}`).join('\n'):'尚無紀錄';
      return i.reply({content:`📒 ${target} 最近帳務\n\`\`\`\n${body}\n\`\`\``,ephemeral:true});
    }
    if(i.commandName==='經濟監控') {
      if(!i.memberPermissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有管理員可以使用');
      const debtors=db.prepare('SELECT user_id FROM bank_accounts WHERE guild_id=?').all(g);
      for(const row of debtors) debt(g,row.user_id);
      const wallets=db.prepare('SELECT balance FROM wallets WHERE guild_id=? ORDER BY balance DESC').all(g).map(row=>row.balance);
      const supply=wallets.reduce((sum,value)=>sum+value,0),players=wallets.length,average=players?Math.floor(supply/players):0;
      const debtStats=db.prepare('SELECT COALESCE(SUM(debt),0) total, SUM(CASE WHEN debt>0 THEN 1 ELSE 0 END) borrowers FROM bank_accounts WHERE guild_id=?').get(g);
      const dayFlow=economyFlow(g,'-1 day'),weekFlow=economyFlow(g,'-7 days');
      const topCount=players?Math.max(1,Math.ceil(players*0.10)):0,topSupply=wallets.slice(0,topCount).reduce((sum,value)=>sum+value,0),topShare=supply>0?topSupply/supply*100:0;
      const sinkText=Object.entries(ECONOMY_SINK_LABELS).map(([kind,label])=>`${label}：**${fmt(weekFlow.sinks[kind])}**`).join('\n');
      const signed=value=>`${value>=0?'+':''}${fmt(value)}`;
      const embed=new EmbedBuilder().setColor(0x00897B).setTitle('📊 伺服器經濟監控')
        .addFields(
          {name:'💰 流通金幣',value:`總量：**${fmt(supply)}**\n玩家：${players} 人\n人均：${fmt(average)}`,inline:true},
          {name:'🏦 銀行負債',value:`本金與利息：**${fmt(debtStats.total||0)}**\n借款人：${debtStats.borrowers||0} 人\n日複利：${(LOAN_DAILY_INTEREST_RATE*100).toFixed(2).replace(/\.00$/,'')}%`,inline:true},
          {name:'🎯 財富集中度',value:`前 10%（${topCount} 人）持有\n**${fmt(topSupply)}／${topShare.toFixed(1)}%**`,inline:true},
          {name:'🕐 最近 24 小時',value:`產生：**${fmt(dayFlow.minted)}**\n銷毀：**${fmt(dayFlow.burned)}**\n淨變化：**${signed(dayFlow.net)}**`,inline:true},
          {name:'📅 最近 7 天',value:`產生：**${fmt(weekFlow.minted)}**\n銷毀：**${fmt(weekFlow.burned)}**\n淨變化：**${signed(weekFlow.net)}**`,inline:true},
          {name:'🔥 7 天指定銷毀',value:sinkText,inline:false}
        )
        .setFooter({text:'玩家交易、黑市密封競標與偷竊屬於轉移；黑市成交手續費、房產、套房、食物、醫療、槍枝與準備費均永久離開流通。'});
      return i.reply({embeds:[embed],ephemeral:true});
    }
    if (i.commandName==='救援同伴') {
      const target=i.options.getUser('玩家',true),method=i.options.getString('方法',true);
      if(target.id===u||target.bot) throw new Error('請選擇另一位玩家');
      const rescuerTeam=getTeam(g,u),targetTeam=getTeam(g,target.id);
      if(!rescuerTeam||!targetTeam||rescuerTeam.id!==targetTeam.id) throw new Error('只能救援同一支隊伍的同伴');
      const targetRemaining=jailRemaining(g,target.id);
      if(!targetRemaining) throw new Error('該玩家目前不在迷子的小黑屋');
      if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前無法進行救援');
      if(method==='photo') {
        const owned=db.prepare('SELECT quantity FROM inventory WHERE guild_id=? AND user_id=? AND item_id=?').get(g,u,'hao_photo')?.quantity||0;
        if(owned<1) throw new Error('背包中沒有 Hao 的女僕拍立得，請先到商城購買');
        db.prepare('UPDATE inventory SET quantity=quantity-1 WHERE guild_id=? AND user_id=? AND item_id=?').run(g,u,'hao_photo');
        await i.reply({embeds:[new EmbedBuilder().setColor(0x9C27B0).setTitle('📸 女僕照交換人質').setDescription('你把 Hao 的女僕拍立得遞給迷子……\n迷子盯著照片沉默了幾秒。')]});
        await sleep(1400); releaseFromJail(g,target.id);
        await i.editReply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('🔓 交換成功！').setDescription(`迷子收下女僕照，放走了 ${target}。`)]});
        scheduleInteractionReplyDeletion(i,JAIL_RESULT_DELETE_DELAY);
        return;
      }
      if(stamina(g,u)<20) throw new Error('救援需要 20 點體力');
      consumeStamina(g,u,20);
      const chance=method==='force'?0.35:0.50;
      const actionText=method==='force'?'你踹開小黑屋大門，準備與迷子正面硬剛！':'你換上精心準備的造型，試圖用色誘轉移迷子的注意力……';
      const rescueImage=jailRescueImageUrl(method);
      const rescueEmbed=new EmbedBuilder().setColor(method==='force'?0xE53935:0xE91E63).setTitle(method==='force'?'🥊 正面救援':'💋 色誘救援').setDescription(actionText);
      await i.reply(jailRescuePayload(rescueEmbed,method));
      await sleep(1500);
      if(Math.random()<chance) {
        releaseFromJail(g,target.id);
        await i.editReply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('🎉 救援成功！').setDescription(`你成功突破迷子的防線，救出了 ${target}！`).setImage(rescueImage)]});
        scheduleInteractionReplyDeletion(i,JAIL_RESULT_DELETE_DELAY);
        return;
      }
      if(method==='force') {
        const releaseAt=Date.now()+2*60*1000;
        db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(g,u,releaseAt,'正面救援失敗');
        db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(g,u); db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(g,u);
        await i.editReply({embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle('💥 救援失敗！').setDescription(`你被迷子反制，也被關進小黑屋 **2 分鐘**；${target} 仍未獲救。`).setImage(rescueImage)]});
        scheduleInteractionReplyDeletion(i,JAIL_RESULT_DELETE_DELAY);
        return;
      }
      await i.editReply({embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle('🙅 色誘失敗！').setDescription(`迷子完全不為所動，${target} 仍然被關著。你已消耗 20 體力。`).setImage(rescueImage)]});
      scheduleInteractionReplyDeletion(i,JAIL_RESULT_DELETE_DELAY);
      return;
    }
    if (i.commandName==='減刑') {
      const remaining=jailRemaining(g,u);
      if(!remaining) throw new Error('你目前不在迷子的小黑屋');
      const method=i.options.getString('方式',true);
      if(method==='full') {
        const currentStamina=stamina(g,u);
        if(currentStamina<=0) throw new Error('你目前沒有任何體力可供迷子調教，至少需要 1 點體力');
        const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`jail_full_training:${u}`).setLabel(`接受調教，消耗全部 ${currentStamina} 體力`).setStyle(ButtonStyle.Danger));
        return i.reply({embeds:[new EmbedBuilder().setColor(0x9C27B0).setTitle('🔓 迷子的肉體調教').setDescription(`迷子提出一項更徹底的減刑方案：\n\n消耗：**目前所有 ${currentStamina} 點體力**\n效果：**立即解除全部刑期並出獄**\n目前刑期：${jailText(remaining)}\n\n確認後體力將直接歸零。`)],components:[row]});
      }
      const used=db.prepare('SELECT used FROM jail_training WHERE guild_id=? AND user_id=?').get(g,u)?.used||0;
      if(used) throw new Error('這次服刑已經使用過調教減刑');
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`jail_training:${u}`).setLabel('願意，花 20 體力換取減刑').setStyle(ButtonStyle.Danger));
      return i.reply({embeds:[new EmbedBuilder().setColor(0x9C27B0).setTitle('迷子的減刑提議').setDescription(`**你是否願意出賣肉體換取減刑?**\n\n消耗：20 體力\n效果：剩餘刑期減半\n目前刑期：${jailText(remaining)}`)],components:[row]});
    }
    if (i.commandName==='賺錢') {
      const jailed=jailRemaining(g,u);
      if(jailed) throw new Error(`你被關在迷子的小黑屋，還有 ${jailText(jailed)} 才能行動`);
      const hospitalized=hospitalRemaining(g,u);
      if(hospitalized) throw new Error(`你正在醫院休養，還有 ${jailText(hospitalized)} 才能行動`);
      const job=i.options.getString('工作',true);
      if(!['dishes','hao','trash','move_bricks','clean_jail','taxi','delivery','maid_photos','street_cleanup','pet_bath','park_gardening','night_market_cleanup','grocery_errand','k_car_wash','mystery_powder','burglary','rebar','wire','robbery'].includes(job)) throw new Error('未知的工作');
      if((job==='rebar'||job==='wire') && balance(g,u)<2000) throw new Error(`${job==='wire'?'剪電線':'偷鋼筋'}失敗可能被罰 ${fmt(2000)}，請先準備足夠金幣`);
      if(job==='burglary') {
        const target=i.options.getUser('目標');
        if(target?.bot) throw new Error('不能指定機器人作為闖空門目標');
        if(target?.id===u) throw new Error('不能闖進自己的家');
        const token=randomUUID().slice(0,8);
        const lobby={guildId:g,leaderId:u,targetId:target?.id||null,members:new Set([u]),createdAt:Date.now()};
        burglaryLobbies.set(token,lobby);
        setTimeout(()=>{if(burglaryLobbies.get(token)===lobby) burglaryLobbies.delete(token);},5*60*1000);
        return i.reply({embeds:[burglaryLobbyEmbed(lobby)],components:[burglaryLobbyRow(token)]});
      }
      const legalJob=['dishes','hao','trash','move_bricks','clean_jail','taxi','delivery','maid_photos','street_cleanup','pet_bath','park_gardening','night_market_cleanup','grocery_errand','k_car_wash'].includes(job);
      if(legalJob && legalWorkCount(g,u)>=5) throw new Error('今天的合法打工次數已達 5 次，請明天再來');
      const staminaAfter=consumeStamina(g,u,10);
      scheduleRandomEvent(i,g,u);
      if(job==='robbery') {
        const policeStrategy='evade';
        const escapeEvent=rollEscapeEvent('heist');
        const counterBonus=policeStrategy==='counter'?8:0;
        const policeReinforcements=policeStrategy==='counter'&&Math.random()<0.20;
        const vehicleBonus=assetHeistBonus(g,u),petHeistBonus=petBonus(g,u,'heist');
        const heatLevel=heistHeat(g,u);
        const soloEscapeChance=Math.min(100,Math.max(1,soloHeistBaseChance(g)+weeklyHeistBonus()+counterBonus+vehicleBonus+petHeistBonus+escapeEvent.modifier-heatLevel*HEIST_HEAT_CHANCE_PENALTY));
        const escaped=!policeReinforcements&&!escapeEvent.forceFail&&Math.random()*100<soloEscapeChance;
        let next=balance(g,u);
        let robberyEarned=0;
        let jailReleaseAt=0;
        if(escaped) {
          const before=next;
          next=changeBalance(g,u,Math.floor(SOLO_HEIST_REWARD*heistHeatLootMultiplier(heatLevel)),'job',u,'搶銀行成功');
          robberyEarned=next-before;
        } else {
          const releaseAt=Date.now()+5*60*1000;
          jailReleaseAt=releaseAt;
          db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(g,u,releaseAt,'搶銀行失敗');
          db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(g,u);
          db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(g,u);
          changeBalance(g,u,0,'jail',u,'搶銀行失敗，關進小黑屋 5 分鐘');
        }
        const campaign=recordHeistCampaign(g,u,'solo',escaped?'success':'failed');
        const heatResult=recordHeistHeat(g,u,escaped?'success':'failed');
        if(escaped) next=campaign.balanceAfter;
        await i.reply(heistScenePayload(new EmbedBuilder().setColor(0xE53935).setTitle('🚨 銀行警報響起！').setDescription(`你抓起鈔票衝出銀行……\n🚓 警車正在後方追趕！\n警方應對：**${policeStrategy==='counter'?'🔫 反擊警察':'🏃 專心逃跑'}**\n體力：${staminaAfter}/${staminaMax(g,u)}`),'chase'));
        const chaseFrames=[
          {color:0x1565C0,title:'🔵 警車逼近！',text:'🚓　　💨　　🏃💰'},
          {color:0xE53935,title:'🔴 前方出現封鎖線！',text:'🚧　🏃💰　　🚓'},
          {color:0x1565C0,title:'🔵 追捕持續中！',text:'🚓💨　　　🏃💰'},
          {color:0xE53935,title:'🔴 最後一個路口！',text:'🚓　🚨　🏃💰　❓'}
        ];
        for(const frame of chaseFrames) {
          await sleep(1200);
          await i.editReply({embeds:[new EmbedBuilder().setColor(frame.color).setTitle(frame.title).setDescription(`${frame.text}\n\n**逃脫判定中……**`)]});
        }
        await sleep(1400);
        const soloEventEmbed=new EmbedBuilder().setColor((escapeEvent.forceFail||policeReinforcements)?0xD94A4A:0xF5B942).setTitle(policeReinforcements?'🚨 特勤增援抵達':escapeEvent.title).setDescription(`${policeReinforcements?'你對警方展開反擊，槍聲引來大批特勤增援，所有退路遭到封鎖！':escapeEvent.text}\n\n${escapeEvent.forceFail?'**猛博美撲倒玩家，逃脫直接失敗！**':policeReinforcements?'**反擊失敗，逃脫直接失敗！**':`本次逃脫率：**${soloEscapeChance}%**`}`);
        await i.editReply(escapeEvent.scene?heistScenePayload(soloEventEmbed,escapeEvent.scene):{embeds:[soloEventEmbed]});
        await sleep(1800);
        if(escaped) {
          const wanted=registerWantedHeist(g,u,robberyEarned,WANTED_SCORE_PER_SOLO_HEIST,'單人銀行搶劫成功');
          const announced=await announceHeistSuccess(g,new EmbedBuilder().setColor(0x35C46A).setTitle('🚨 搶劫成功公告').setDescription(`<@${u}> 成功甩開追兵，完成單人銀行搶劫！`).addFields(
            {name:'💰 實際收益',value:fmt(robberyEarned),inline:true},
            {name:'🎯 逃脫成功率',value:`${soloEscapeChance}%`,inline:true},
            {name:'🐦 同行寵物加成',value:`+${petHeistBonus.toFixed(1)}%`,inline:true},
            {name:'🔥 搶劫熱度',value:heistHeatResultText(heatResult),inline:true},
            {name:'🚓 警方通緝',value:`${wanted.rank}\n通緝值：${wanted.wantedScore}/${WANTED_MAX_SCORE}｜警方懸賞：${fmt(wanted.bountyAmount)}`,inline:true},
            {name:'💨 逃脫事件',value:`${escapeEvent.title}\n${escapeEvent.text}`.slice(0,1024)}
          ));
          const payload=heistScenePayload(new EmbedBuilder().setColor(0x35C46A).setTitle('🏦 搶銀行成功！').setDescription(`你成功甩開追兵，實際帶回 **${fmt(robberyEarned)}**！\n\n逃脫事件：**${escapeEvent.title}**\n${escapeEvent.text}\n金庫：${fmt(next)}\n\n🚨 **警方通緝已建立**\n${wanted.rank}｜通緝值 **${wanted.wantedScore}/${WANTED_MAX_SCORE}**｜警方懸賞 **${fmt(wanted.bountyAmount)}**\n其他玩家可用 \`/賞金獵人 通緝榜\` 接取追捕。${announced?'':'\n\n⚠️ 搶劫公告未送達，請管理員重新設定公告頻道並檢查權限。'}`),'success');
          payload.embeds[0].setDescription(payload.embeds[0].data.description+heistCampaignResultText(campaign)+'\n\n'+heistHeatResultText(heatResult));
          return publishLatestHeistResult(i,payload);
        }
        if(escapeEvent.forceFail) incrementAchievementProgress(g,u,'pomeranianVictim');
        const failureScene=escapeEvent.scene||(escapeEvent.forceFail?'arrested':'surrounded');
        const payload=heistScenePayload(new EmbedBuilder().setColor(0x1F1F1F).setTitle('🚔 搶銀行失敗！').setDescription(`${escapeEvent.forceFail?`${POLICE_DOG_TEXT}\n猛博美將你撲倒在地，警員立刻上前逮捕。`:'你沒有逃過追捕。'}\n你被關進 **迷子的小黑屋 5 分鐘**。\n期間不能進行任何遊戲或再次賺錢。`),failureScene);
        payload.embeds[0].setDescription(payload.embeds[0].data.description+heistCampaignResultText(campaign)+'\n\n'+heistHeatResultText(heatResult)+jailExitPromptText(jailReleaseAt));
        payload.components=jailExitRows(jailReleaseAt);
        return publishLatestHeistResult(i,payload);
      }
      if(job==='rebar' || job==='wire') {
        const isWire=job==='wire';
        const item=isWire?'電線':'鋼筋';
        const reward=isWire?5000:4000;
        const sold=Math.random()<0.30;
        await i.reply({embeds:[new EmbedBuilder().setColor(0x607D8B).setTitle(`${isWire?'⚡ 剪電線':'🏗️ 偷鋼筋'}行動中…`).setDescription(isWire?'你趁四下無人剪下電線，正準備離開現場……':'你趁四下無人扛起鋼筋，正準備離開工地……')]});
        await sleep(1500);
        if(sold) {
          const before=balance(g,u), next=changeBalance(g,u,reward,'job',u,`成功把${item}賣出`), actual=next-before;
          await i.editReply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle(`💰 ${item}成功賣出！`).setDescription(`你順利把${item}賣掉，獲得 **${fmt(actual)}**！\n金庫：${fmt(next)}`)]});
          scheduleInteractionReplyDeletion(i);
          return;
        }
        const medicalReason=isWire?'剪電線失敗，高壓電休克違法罰款':'偷鋼筋失敗，斷腿違法罰款';
        changeBalance(g,u,-2000,'fine',u,medicalReason);
        const releaseAt=Date.now()+2*60*1000;
        db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(g,u,releaseAt,`${isWire?'剪電線':'偷鋼筋'}被抓`);
        db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(g,u);
        db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(g,u);
        const failureText=isWire?'你被高壓電電到休克，只能住院接受治療。':'你被發現後被打到斷腿，只能進醫院休養。';
        const hospitalEvent=applyHospitalRandomEvent(g,u);
        const hospitalEmbed=new EmbedBuilder().setColor(0xD94A4A).setTitle(`🏥 ${isWire?'剪電線':'偷鋼筋'}失敗！`).setDescription(`${failureText}\n支付違法罰款：**${fmt(2000)}**\n另外關進迷子的小黑屋 **2 分鐘**。${hospitalEvent.text}\n\n金庫：${fmt(balance(g,u))}`);
        if(hospitalEvent.image) {
          hospitalEmbed.setImage(`attachment://${hospitalEvent.image.name}`);
          return i.editReply({embeds:[hospitalEmbed],files:[new AttachmentBuilder(hospitalEvent.image.path,{name:hospitalEvent.image.name})]});
        }
        return i.editReply({embeds:[hospitalEmbed]});
      }
      if(job==='mystery_powder') {
        await i.reply({embeds:[new EmbedBuilder().setColor(0x795548).setTitle('📦 運輸神秘粉末').setDescription(`你接過一箱沒有標籤的神秘粉末，沿著小路前往交貨地點……\n體力：${staminaAfter}/${staminaMax(g,u)}`)]});
        await sleep(1600);
        if(Math.random()<0.60) {
          const reward=3500,before=balance(g,u),next=changeBalance(g,u,reward,'job',u,'運輸神秘粉末成功'),actual=next-before;
          return i.editReply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('📦 神秘貨物送達！').setDescription(`你成功避開巡邏並完成交貨，獲得 **${fmt(actual)}**。\n金庫：${fmt(next)}`)]});
        }
        const fine=Math.min(1500,balance(g,u));
        if(fine) changeBalance(g,u,-fine,'fine',u,'運輸神秘粉末被查獲');
        const releaseAt=Date.now()+2*60*1000;
        db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(g,u,releaseAt,'運輸神秘粉末被查獲');
        db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(g,u);
        db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(g,u);
        return i.editReply({embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle('🚔 神秘貨物被查獲！').setDescription(`巡邏警員攔下你的車並找到整箱粉末。\n罰款：**${fmt(fine)}**\n關進迷子的小黑屋：**2 分鐘**\n金庫：${fmt(balance(g,u))}`)]});
      }
      if(job==='burglary') {
        const target=i.options.getUser('目標');
        if(target?.bot) throw new Error('不能指定機器人作為闖空門目標');
        if(target?.id===u) throw new Error('不能闖進自己的家');
        const targetText=target?`<@${target.id}> 的住處`:'一間無人住宅';
        await i.reply({embeds:[new EmbedBuilder().setColor(0x455A64).setTitle('🏚️ 闖空門行動中…').setDescription(`你確認四下無人，悄悄摸進 **${targetText}**……\n體力：${staminaAfter}/${staminaMax(g,u)}`)]});
        await sleep(1600);
        if(Math.random()<burglarySuccessRate(1)) {
          if(target) {
            const targetCoins=balance(g,target.id);
            if(targetCoins<=0) return i.editReply({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('🕸️ 撲了個空！').setDescription(`<@${target.id}> 的金庫空空如也，你只好兩手空空離開。`)]});
            const stolen=randomBurglaryTheft(targetCoins);
            if(!stolen) return i.editReply({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('🕸️ 撲了個空！').setDescription(`<@${target.id}> 的金庫沒有足夠的整數金幣可以帶走。`)]});
            changeBalance(g,target.id,-stolen,'theft',u,`遭 <@${u}> 闖空門`);
            const next=changeBalance(g,u,stolen,'theft',u,`闖入 <@${target.id}> 住處`);
            return i.editReply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('💰 闖空門成功！').setDescription(`你從 <@${target.id}> 的金庫拿走 **${fmt(stolen)}** 並順利離開。\n你的金庫：${fmt(next)}`)]});
          }
          const reward=Math.floor(Math.random()*1801)+1200,before=balance(g,u),next=changeBalance(g,u,reward,'job',u,'闖空門成功'),actual=next-before;
          return i.editReply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle('💰 闖空門成功！').setDescription(`你在無人住宅找到值錢物品，變賣後獲得 **${fmt(actual)}**。\n金庫：${fmt(next)}`)]});
        }
        const releaseAt=Date.now()+2*60*1000;
        db.prepare('INSERT INTO jail(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(g,u,releaseAt,'闖空門被逮捕');
        db.prepare('DELETE FROM jail_training WHERE guild_id=? AND user_id=?').run(g,u);
        db.prepare('DELETE FROM jail_escape WHERE guild_id=? AND user_id=?').run(g,u);
        return i.editReply({embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle('🚨 闖空門失敗！').setDescription(`你觸發警報，被趕來的警員當場逮捕。\n關進迷子的小黑屋：**2 分鐘**`)]});
      }
      if(job==='taxi' && Math.random()<0.15) {
        legalWorkCount(g,u,true);
        const releaseAt=Date.now()+2*60*1000;
        db.prepare('INSERT INTO hospital_lock(guild_id,user_id,release_at,reason) VALUES(?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET release_at=excluded.release_at,reason=excluded.reason').run(g,u,releaseAt,'開計程車遭三寶撞傷');
        const hospitalEvent=applyHospitalRandomEvent(g,u);
        const actualRemaining=hospitalRemaining(g,u);
        const accidentEmbed=new EmbedBuilder().setColor(0xD94A4A).setTitle('🚕💥 計程車特殊事件：遇到三寶！').setDescription(`你正常行駛時突然被三寶撞上，只能送醫治療。\n本次沒有獲得工資，需休養 **${jailText(actualRemaining)}**。${hospitalEvent.text}`);
        if(hospitalEvent.image) {
          accidentEmbed.setImage(`attachment://${hospitalEvent.image.name}`);
          return i.reply({embeds:[accidentEmbed],files:[new AttachmentBuilder(hospitalEvent.image.path,{name:hospitalEvent.image.name})]});
        }
        return i.reply({embeds:[accidentEmbed]});
      }
      const jobs={
        dishes:{amount:100,title:'🍽️ 餐廳洗盤子',message:'你把堆積如山的盤子洗乾淨了！'},
        hao:{amount:500,title:'🛁 幫 Hao 搓背',message:'Hao 對你的搓背技術非常滿意！'},
        trash:{amount:500,title:'🗑️ 幫迷子倒垃圾',message:'你幫迷子清空了所有垃圾！'},
        move_bricks:{amount:800,title:'🧱 幫 K 老搬磚',message:'你頂著烈日把整車磚塊搬到工地，K 老滿意地付了工錢！'},
        clean_jail:{amount:600,title:'🧹 幫迷子打掃小黑屋',message:'你把迷子的小黑屋刷得乾乾淨淨，連鐵欄杆都亮到反光！'},
        taxi:{amount:750,title:'🚕 開計程車',message:'你安全載完一整輪客人，還收到了一筆不錯的小費！'},
        delivery:{amount:650,title:'🛵 送外送',message:'你趕在餐點冷掉前送達，顧客給了五星好評！'},
        maid_photos:{amount:1200,title:'📸 幫 Hao 拍女僕寫真',message:'你替 Hao 完成一組女僕寫真，成品意外地大受好評！'},
        street_cleanup:{amount:900,title:'🗑️ 路邊撿垃圾',message:'你把街角與人行道整理得乾乾淨淨，居民都向你道謝！'},
        pet_bath:{amount:1500,title:'🛁 幫寵物洗澡',message:'你替社區毛孩洗香香，牠們搖著尾巴送你離開！'},
        park_gardening:{amount:1100,title:'🌿 公園園藝',message:'你修剪花草、澆灌花圃，公園重新有了精神！'},
        night_market_cleanup:{amount:1300,title:'🏮 夜市收攤',message:'你俐落收好攤位與桌椅，老闆多塞了一份宵夜當謝禮！'},
        grocery_errand:{amount:1400,title:'🛒 社區代購',message:'你準時把採買送到鄰居手上，獲得了實在的跑腿費！'},
        k_car_wash:{amount:K_CAR_WASH_BASE_REWARD,title:'🧽 幫 K 佬洗車',message:'你幫 K 佬把豪車洗得閃閃發亮！'}
      };
      const selected=jobs[job];
      if(!selected) throw new Error('未知的工作');
      const earned=Math.floor(selected.amount*workMultiplier(g,u));
      legalWorkCount(g,u,true);
      const before=balance(g,u), next=changeBalance(g,u,earned,'job',u,selected.title), actual=next-before;
      if(job==='k_car_wash'&&Math.random()<K_CAR_WASH_SCRATCH_CHANCE) {
        const compensation=Math.min(K_CAR_WASH_SCRATCH_COMPENSATION,next);
        const finalBalance=compensation
          ?changeBalance(g,u,-compensation,'fine',u,'幫 K 佬洗車時刮傷豪車')
          :next;
        const compensationNote=compensation<K_CAR_WASH_SCRATCH_COMPENSATION
          ?`\n金庫不足，實際扣除：**${fmt(compensation)}**（金庫已歸零）`
          :'';
        return i.reply({embeds:[new EmbedBuilder().setColor(0xD94A4A).setTitle('🚘💥 幫 K 佬洗車｜刮傷豪車').setDescription(`**好消息：刮到一輛豪車。**\n**壞消息：刮到一輛豪車。**\n\n洗車工資：**${fmt(actual)}**\n賠償：**${fmt(K_CAR_WASH_SCRATCH_COMPENSATION)}**${compensationNote}\n本次淨變動：**${fmt(finalBalance-before)}**\n金庫：${fmt(finalBalance)}`)]});
      }
      return i.reply({embeds:[new EmbedBuilder().setColor(0x35C46A).setTitle(selected.title).setDescription(`${selected.message}\n獲得 **${fmt(actual)}**\n金庫：${fmt(next)}`)]});
    }
    const jailed=jailRemaining(g,u);
    if(jailed) throw new Error(`你被關在迷子的小黑屋，還有 ${jailText(jailed)} 才能進行遊戲`);
    const hospitalized=hospitalRemaining(g,u);
    if(hospitalized) throw new Error(`你正在醫院休養，還有 ${jailText(hospitalized)} 才能進行遊戲`);
    if(i.commandName==='夾娃娃機') {
      if(!ACTIVITY_PUBLIC_URL||!ACTIVITY_SIGNING_SECRET) throw new Error('網頁版夾娃娃機入口尚未完成設定，請稍後再試');
      const active=db.prepare("SELECT * FROM web_claw_games WHERE guild_id=? AND user_id=? AND status='pending' AND expires_at>? ORDER BY created_at DESC LIMIT 1").get(g,u,Date.now());
      if(active) {
        const activeUrl=clawActivityUrl(g,u,active.game_id,active.expires_at);
        const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setURL(activeUrl).setLabel('繼續操作夾娃娃機').setEmoji('🕹️').setStyle(ButtonStyle.Link));
        return i.reply({content:'你已經有一台尚未落爪的夾娃娃機，請先完成或等待 10 分鐘逾時。',components:[row],ephemeral:true});
      }
      const needed=staminaCost(g,u,CLAW_MACHINE_STAMINA);
      if(stamina(g,u)<needed) throw new Error(`夾娃娃機需要 ${needed} 點體力`);
      if(balance(g,u)<CLAW_MACHINE_COST) throw new Error(`啟動夾娃娃機需要 ${fmt(CLAW_MACHINE_COST)} 金幣`);
      const gameId=randomUUID(),expiresAt=Date.now()+CLAW_MACHINE_DURATION_MS,url=clawActivityUrl(g,u,gameId,expiresAt);
      const prizes=clawMachinePrizes(g,u);
      db.exec('BEGIN IMMEDIATE');
      try {
        consumeStamina(g,u,CLAW_MACHINE_STAMINA);
        changeBalanceUnlocked(g,u,-CLAW_MACHINE_COST,'claw_machine',u,'啟動互動夾娃娃機｜金幣直接銷毀');
        db.prepare(`INSERT INTO web_claw_games(
          game_id,guild_id,user_id,cost,prizes_json,status,claw_x,expires_at
        ) VALUES(?,?,?,?,?,'pending',50,?)`).run(gameId,g,u,CLAW_MACHINE_COST,JSON.stringify(prizes),expiresAt);
        db.exec('COMMIT');
      } catch(error) {
        db.exec('ROLLBACK');
        throw error;
      }
      const embed=new EmbedBuilder().setColor(0xEF4DA8).setTitle('🕹️ 霓虹寶庫｜互動夾娃娃機').setDescription(`機台已啟動！請從網站親自控制爪子左右移動，再選擇落爪位置。\n\n機台費：**${fmt(CLAW_MACHINE_COST)} 金幣**\n體力消耗：**${needed}**\n操作時間：**10 分鐘**\n獎品種類：**車輛／房產／槍枝／彈藥**\n\n瞄得越準越容易抓住；高價獎品爪力較鬆。結果與資產發放均由 Oracle 伺服器判定。`);
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setURL(url).setLabel('開啟互動夾娃娃機').setEmoji('🕹️').setStyle(ButtonStyle.Link));
      return i.reply({embeds:[embed],components:[row]});
    }
    if(i.commandName==='抽積木') {
      if(!ACTIVITY_PUBLIC_URL||!ACTIVITY_SIGNING_SECRET) throw new Error('網頁版堆積木入口尚未完成設定，請稍後再試');
      const active=db.prepare("SELECT * FROM web_jenga_games WHERE guild_id=? AND user_id=? AND status='pending' AND expires_at>? ORDER BY created_at DESC LIMIT 1").get(g,u,Date.now());
      if(active) {
        const activeUrl=jengaActivityUrl(g,u,active.game_id,active.expires_at);
        const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setURL(activeUrl).setLabel('繼續尚未完成的堆積木').setEmoji('🧱').setStyle(ButtonStyle.Link));
        return i.reply({content:'你已經有一場尚未完成的堆積木，請先完成或等待票券逾時。',components:[row],ephemeral:true});
      }
      const allIn=i.options.getBoolean('歐印')===true,bet=resolveBet(i,g,u),needed=staminaCost(g,u,10);
      if(stamina(g,u)<needed) throw new Error(`抽積木需要 ${needed} 點體力`);
      const gameId=randomUUID(),expiresAt=Date.now()+20*60*1000,url=jengaActivityUrl(g,u,gameId,expiresAt);
      db.exec('BEGIN IMMEDIATE');
      try {
        consumeStamina(g,u,10);
        changeBalanceUnlocked(g,u,-bet,'bet',u,'網頁版抽積木');
        db.prepare(`INSERT INTO web_jenga_games(
          game_id,guild_id,user_id,bet,all_in,pulls,risk_bonus,blocks_json,status,expires_at,updated_at
        ) VALUES(?,?,?,?,?,0,0,?,'pending',?,?)`).run(gameId,g,u,bet,allIn?1:0,JSON.stringify(webJengaBlocks(0)),expiresAt,Date.now());
        db.exec('COMMIT');
      } catch(error) {
        db.exec('ROLLBACK');
        throw error;
      }
      scheduleRandomEvent(i,g,u);
      const imageName='jenga-tower-stable.png',image=new AttachmentBuilder(assetPath('jenga/tower-stable.png'),{name:imageName});
      const embed=new EmbedBuilder().setColor(0xC47A32).setTitle('🧱 網頁版堆積木｜高塔挑戰').setDescription(`專屬遊戲已建立，請使用下方按鈕開啟圖片版積木塔。\n\n下注：**${fmt(bet)} 金幣**\n體力消耗：**${needed}**\n有效時間：**20 分鐘**\n\n所有積木風險、倒塌結果與派彩都由 Oracle 伺服器判定；重新整理不會重抽或重複派彩。`).setImage(`attachment://${imageName}`);
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setURL(url).setLabel('開啟圖片版堆積木').setEmoji('🧱').setStyle(ButtonStyle.Link));
      return i.reply({embeds:[embed],files:[image],components:[row]});
    }
    if(i.commandName==='骰盅吹牛') {
      const opponent=i.options.getUser('對手',true),bet=resolveBet(i,g,u);
      if(opponent.id===u) throw new Error('不能向自己發起骰盅吹牛挑戰。');
      if(opponent.bot) throw new Error('機器人不能參加骰盅吹牛 PVP。');
      if(liarDiceActiveForUser(g,u)) throw new Error('你已經有一場等待回應或進行中的骰盅吹牛。');
      if(liarDiceActiveForUser(g,opponent.id)) throw new Error('對手已經有一場等待回應或進行中的骰盅吹牛。');
      if(jailRemaining(g,opponent.id)||hospitalRemaining(g,opponent.id)) throw new Error('對手目前無法參加遊戲。');
      validBet(g,u,bet);
      try { validBet(g,opponent.id,bet); }
      catch(error) { throw new Error(`對手${error.message}`); }
      const challengerCost=staminaCost(g,u,5),opponentCost=staminaCost(g,opponent.id,5);
      if(stamina(g,u)<challengerCost) throw new Error(`骰盅吹牛需要 ${challengerCost} 點體力。`);
      if(stamina(g,opponent.id)<opponentCost) throw new Error(`對手體力不足，需要 ${opponentCost} 點。`);
      const token=Math.random().toString(36).slice(2,10),session={
        guildId:g,channelId:i.channelId,messageId:null,bet,
        challengerId:u,opponentId:opponent.id,
        names:{[u]:i.user.globalName||i.user.username,[opponent.id]:opponent.globalName||opponent.username},
        status:'pending',charged:false,settled:false,dice:{},bid:null,currentId:null,lastAction:null,
        expiresAt:Date.now()+60*1000,timer:null
      };
      liarDiceSessions.set(token,session);
      const reply=await i.reply({
        content:`<@${opponent.id}>，你收到一場骰盅吹牛 PVP 挑戰！`,
        embeds:[liarDiceChallengeEmbed(session)],
        components:[liarDiceChallengeRow(token)],
        allowedMentions:{users:[opponent.id]},
        fetchReply:true
      });
      session.messageId=reply.id;
      scheduleLiarDiceExpiry(token);
      return;
    }
    if(i.commandName==='競速pvp'||i.commandName==='寵物競速pvp') {
      const type=i.commandName==='競速pvp'?'vehicle':'pet';
      const opponent=i.options.getUser('對手',true),bet=resolveBet(i,g,u);
      if(opponent.id===u) throw new Error('不能向自己發起 PVP 挑戰。');
      if(opponent.bot) throw new Error('機器人不能參加 PVP 競速。');
      if(activeRaceForUser(g,u)) throw new Error('你已經有一場進行中或等待回應的競賽。');
      if(activeRaceForUser(g,opponent.id)) throw new Error('對手已經有一場進行中或等待回應的競賽。');
      if(!raceChoices(g,u,type).length) throw new Error(type==='vehicle'?'你目前沒有可參賽的汽車或機車。':'你目前沒有可參賽的寵物。');
      if(!raceChoices(g,opponent.id,type).length) throw new Error(type==='vehicle'?'對手目前沒有可參賽的汽車或機車。':'對手目前沒有可參賽的寵物。');
      validBet(g,u,bet);
      const needed=staminaCost(g,u,type==='vehicle'?10:8);
      if(stamina(g,u)<needed) throw new Error(`${i.commandName}需要 ${needed} 點體力`);
      const token=Math.random().toString(36).slice(2,10),expiresAt=Date.now()+60*1000;
      const session={
        guildId:g,type,bet,challengerId:u,opponentId:opponent.id,
        names:{[u]:i.user.globalName||i.user.username,[opponent.id]:opponent.globalName||opponent.username},
        selections:{[u]:null,[opponent.id]:null},status:'pending',charged:false,settled:false,expiresAt
      };
      pvpRaceSessions.set(token,session);
      setTimeout(()=>{const current=pvpRaceSessions.get(token);if(current&&current.status==='pending'&&current.expiresAt<=Date.now()) pvpRaceSessions.delete(token);},61*1000);
      return i.reply({
        content:`<@${opponent.id}>，你收到一場${type==='vehicle'?'競速':'寵物競速'} PVP 挑戰！`,
        embeds:[pvpRaceEmbed(session)],components:[pvpRaceChallengeRow(token)],
        allowedMentions:{users:[opponent.id]}
      });
    }
    if(i.commandName==='競速'||i.commandName==='寵物競賽') {
      const type=i.commandName==='競速'?'vehicle':'pet';
      if(activeRaceForUser(g,u)) throw new Error('你已經有一場進行中或等待回應的競賽。');
      const choices=raceChoices(g,u,type);
      if(!choices.length) throw new Error(type==='vehicle'?'你目前沒有可參賽的汽車或機車，請先到資產商城購買。':'你目前沒有可參賽的寵物，請先到寵物店領養。');
      const allIn=i.options.getBoolean('歐印')===true,bet=resolveBet(i,g,u);
      const needed=staminaCost(g,u,type==='vehicle'?10:8);
      if(stamina(g,u)<needed) throw new Error(`${i.commandName}需要 ${needed} 點體力`);
      const token=Math.random().toString(36).slice(2,10);
      const session={guildId:g,userId:u,type,bet,allIn,selectedId:null,running:false,expiresAt:Date.now()+2*60*1000};
      raceSessions.set(token,session);
      setTimeout(()=>{const current=raceSessions.get(token);if(current&&!current.running) raceSessions.delete(token);},2*60*1000+1000);
      return i.reply(raceSelectionPayload(token,session));
    }
    if(i.commandName==='汽車盲盒') {
      const packId=i.options.getString('車包')||'standard',pack=blindBoxPacks[packId];
      if(!pack) throw new Error('找不到這個汽車盲盒車包');
      const quantity=i.options.getInteger('數量')??1,unitPrice=pack.price,total=unitPrice*quantity;
      validBet(g,u,total);
      consumeStamina(g,u,pack.stamina*quantity);
      scheduleRandomEvent(i,g,u);
      changeBalance(g,u,-total,'asset_purchase',u,`購買${pack.name} x${quantity}`);
      const openingEmbed=new EmbedBuilder().setColor(pack.color).setTitle(`🎁 ${pack.name}開箱中…`).setDescription(`購買數量：**${quantity}**\n支付：**${fmt(total)}**\n消耗體力：**${pack.stamina*quantity}**\n\n📦 📦 📦\n正在拆開包裝……`);
      const openingPayload={embeds:[openingEmbed]};
      const openingMedia=pack.openingAnimation||pack.preview;
      if(openingMedia&&existsSync(assetPath(openingMedia))) {
        const openingMediaName=`${packId}_pack_opening${extname(openingMedia)||'.jpg'}`;
        openingPayload.files=[new AttachmentBuilder(assetPath(openingMedia),{name:openingMediaName})];
        openingEmbed.setImage(`attachment://${openingMediaName}`);
      }
      await i.reply(openingPayload);
      if(pack.openingAnimation) {
        await sleep(pack.openingDuration||3000);
      } else {
        await sleep(900);
        await i.editReply({embeds:[new EmbedBuilder().setColor(pack.color).setTitle('✨ 車庫鑰匙正在掉落…').setDescription(`🔑　❔　🔑　❔　🔑\n\n${pack.shortName}車款抽選中……`) ]});
        await sleep(1100);
      }
      const pulls=[];
      for(let n=0;n<quantity;n++) {
        const assetId=drawBlindBoxAssetId(packId);
        const prize=grantAssetPrize(g,u,assetId,1,pack.name);
        pulls.push({assetId,...prize});
      }
      const counts=new Map();
      pulls.forEach(pull=>counts.set(pull.assetId,(counts.get(pull.assetId)||0)+1));
      const hiddenIds=blindBoxPackHiddenIds(packId);
      const hidden=pulls.find(pull=>hiddenIds.includes(pull.assetId));
      const showcase=hidden||pulls[0],asset=assetCatalog[showcase.assetId];
      const results=[...counts.entries()].map(([assetId,count])=>{const item=assetCatalog[assetId],buffId=ensureAssetBuff(g,u,assetId);return `${item.name} × **${count}**\n└ ${assetBuffs[buffId].name}`;}).join('\n\n');
      const imageName=`${showcase.assetId}${extname(asset.image)||'.jpg'}`,attachment=new AttachmentBuilder(assetPath(asset.image),{name:imageName});
      const hiddenRate=blindBoxPackHiddenRate(packId);
      const packFooter=`本次汽車盲盒：**${pack.shortName}**｜展示車款機率：**${blindBoxChanceLabel(showcase.assetId,packId)}**${hiddenIds.length?`\n隱藏車總機率：**${hiddenRate}%／每盒**`:''}`;
      const embed=new EmbedBuilder().setColor(hidden?0xFFD700:pack.color).setTitle(hidden?'🎴 隱藏車輛出現！':`🚘 ${pack.name}開箱結果`).setDescription(`${hidden?`🎊 **${asset.name} 以 ${blindBoxChanceLabel(showcase.assetId,packId)} 的機率現身！**\n\n`:''}${results}\n\n所有汽車已停入 \`/車庫\`。\n金庫：**${fmt(balance(g,u))}**\n${packFooter}`).setImage(`attachment://${imageName}`);
      await i.editReply({embeds:[embed],files:[attachment],attachments:[]});
      scheduleInteractionReplyDeletion(i);
      return;
    }
    if(i.commandName==='幸運輪盤') {
      const spin=spinLuckyWheel(g,u),mysteryId=spin.grandPrize.assetId,mystery=spin.grandPrize.asset;
      const {reward,jackpot,wheelResult}=spin;
      const extension=mystery.image.split('.').pop(),imageName=`wheel-grand-prize.${extension}`;
      const attachment=new AttachmentBuilder(assetPath(mystery.image),{name:imageName});
      const mysteryImage=`attachment://${imageName}`;
      const wheelAnimationName=`lucky-wheel-${wheelResult}.gif`;
      const wheelAnimation=new AttachmentBuilder(luckyWheelSpinGifs[wheelResult],{name:wheelAnimationName});
      await i.reply({
        embeds:[new EmbedBuilder().setColor(0x9C27B0).setTitle(`🎡 ${spin.cost?'付費':'免費'}幸運輪盤轉動中…`)
          .setDescription(`本次：**${spin.cost?`${fmt(spin.cost)} 金幣`:'免費'}**｜不消耗體力\n今日進度：**${spin.used}／${LUCKY_WHEEL_MAX_SPINS} 次**｜免費剩餘：**${spin.freeRemaining} 次**\n本期最大獎：**${mystery.name}**\n\n✨ 輪盤正在加速、追光並逐步減速……`)
          .setImage(`attachment://${wheelAnimationName}`)],
        files:[attachment,wheelAnimation]
      });
      await sleep(5700);
      let resultText;
      if(jackpot) {
        resultText=`🎊 **最大獎！本期隱藏車輛正式揭曉！**\n\n${mystery.name} 已直接停入你的 \`/車庫\`。\n固定增益：**${assetBuffLabel(mysteryId,spin.buffId)}**\n${assetBuffDescription(mysteryId,spin.buffId)}`;
      } else {
        if(reward) {
          resultText=wheelResult==='diamond'
            ?`💎 輪盤停在鑽石大獎格！\n獲得：**${fmt(spin.credited)} 金幣**`
            :`🪙 輪盤停在金條獎格！\n獲得：**${fmt(spin.credited)} 金幣**`;
        } else resultText='💨 輪盤停在空獎格，這次沒有獲得獎品。';
      }
      const embed=new EmbedBuilder().setColor(jackpot?0xFFD700:wheelResult==='diamond'?0x4FC3F7:reward?0xF5B942:0x607D8B).setTitle(jackpot?'🏆 幸運輪盤｜傳說大獎':'🎡 幸運輪盤｜開獎結果').setDescription(`${resultText}\n\n今日進度：**${spin.used}／${LUCKY_WHEEL_MAX_SPINS} 次**｜今日剩餘：**${spin.remaining} 次**\n免費剩餘：**${spin.freeRemaining} 次**｜第 6 次起每次：**${fmt(LUCKY_WHEEL_PAID_SPIN_PRICE)}**\n金庫：**${fmt(spin.balance)}**\n整體中獎率：**${LUCKY_WHEEL_TOTAL_WIN_RATE}%**｜隱藏車機率：**${LUCKY_WHEEL_JACKPOT_RATE}%**\n本期至 <t:${Math.floor(spin.grandPrize.endsAt/1000)}:R>，每 ${LUCKY_WHEEL_CYCLE_DAYS} 天更新`).setImage(jackpot?mysteryImage:`attachment://${wheelAnimationName}`);
      return i.editReply({embeds:[embed]});
    }
    let bingoSelection=null;
    if(i.commandName==='賓果') {
      bingoSelection=i.options.getString('號碼',true).split(/[,，\s]+/).filter(Boolean).map(Number);
      if(bingoSelection.length!==9 || bingoSelection.some(n=>!Number.isInteger(n)||n<1||n>25) || new Set(bingoSelection).size!==9) {
        throw new Error('賓果必須輸入 9 個不重複的 1～25 數字，可用空格、英文逗號或中文逗號分隔，例如：1 3 5 7 9 11 13 15 17');
      }
    }
    const allIn=i.options.getBoolean('歐印')===true,bet=resolveBet(i,g,u);
    consumeStamina(g,u,10);
    scheduleRandomEvent(i,g,u);
    changeBalance(g,u,-bet,'bet',u,i.commandName);
    if(i.commandName==='射龍門') {
      let a=drawCard(),b=drawCard(); while(b.rank===a.rank)b=drawCard(); if(a.rank>b.rank)[a,b]=[b,a];
      const token=Math.random().toString(36).slice(2,10);
      dragonGateGames.set(token,{userId:u,bet,allIn,a,b}); setTimeout(()=>dragonGateGames.delete(token),5*60*1000);
      const gap=b.rank-a.rank-1,risk=gap<=2?'非常危險':gap<=5?'普通':'相當有利';
      const row=new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`dragon_gate:${token}:shoot`).setLabel('射牌').setEmoji('🎯').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`dragon_gate:${token}:pass`).setLabel('不射，退回下注').setEmoji('✋').setStyle(ButtonStyle.Secondary)
      );
      return i.reply({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('🚪 射龍門｜是否射牌？').setDescription(`左門：**${cardText(a)}**\n右門：**${cardText(b)}**\n中間共有 **${Math.max(0,gap)}** 個點數，局勢：**${risk}**\n\n🎯 射牌：抽出第三張牌進行勝負判定\n✋ 不射：放棄本局並退回下注`)],components:[row]});
    }
    if(i.commandName==='刮刮樂') {
      const icons=['💰','💎','⭐','🍀','🔔'];
      const scratched=Array.from({length:3},()=>icons[Math.floor(Math.random()*icons.length)]);
      const counts=new Map(); scratched.forEach(symbol=>counts.set(symbol,(counts.get(symbol)||0)+1));
      const best=Math.max(...counts.values()), payout=best===3?bet*10:best===2?bet*2:0;
      const ticketId=randomUUID(),expiresAt=Date.now()+20*60*1000;
      const webUrl=scratchActivityUrl(g,u,ticketId,expiresAt);
      if(webUrl) {
        db.prepare(`INSERT INTO web_scratch_tickets(
          ticket_id,guild_id,user_id,bet,icons_json,payout,all_in,status,expires_at
        ) VALUES(?,?,?,?,?,?,?,'pending',?)`).run(ticketId,g,u,bet,JSON.stringify(scratched),payout,allIn?1:0,expiresAt);
        const row=new ActionRowBuilder().addComponents(
          new ButtonBuilder().setURL(webUrl).setLabel('開啟實體刮刮卡').setEmoji('🪙').setStyle(ButtonStyle.Link)
        );
        return i.reply({
          embeds:[new EmbedBuilder()
            .setColor(0xF5B942)
            .setTitle('🪙 刮刮樂｜你的實體刮刮卡')
            .setDescription(`刮刮卡已印製完成！使用下方按鈕開啟專屬卡片，用手指或滑鼠完整刮除銀色塗層。\n\n必須刮開 **100%** 才會派獎。三個相同獲得 **10 倍**，兩個相同獲得 **2 倍**。\n下注：**${fmt(bet)}**｜卡片有效時間：**20 分鐘**\n\n結果已由伺服器封存，重新整理不會改變獎項或重複派彩。`)],
          components:[row]
        });
      }
      const token=Math.random().toString(36).slice(2,10);
      const ticket={userId:u,bet,allIn,icons:scratched,payout,revealed:new Set()};
      scratchTickets.set(token,ticket);
      setTimeout(()=>scratchTickets.delete(token),10*60*1000);
      return i.reply({embeds:[new EmbedBuilder().setColor(0xF5B942).setTitle('🪙 刮刮樂｜手動刮獎').setDescription('點擊下方三個格子，親手逐一刮開圖案！\n三格全部刮開後才會派彩。')],components:[scratchRow(token,ticket)]});
    }
    if(i.commandName==='比大小') {
      const p=drawCard(), d=drawCard();
      let payout=0, result='莊家獲勝。', color=0xD94A4A;
      if(p.value>d.value){payout=bet*2;result='🎉 你贏了！';color=0x35C46A;}
      else if(p.value===d.value){payout=bet;result='🤝 平手，退回下注。';color=0xF5B942;}
      const settlement=settleGamePayout(g,u,bet,payout,i.commandName,{allIn});
      await i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle('🃏 比大小｜準備開牌').setDescription(`**玩家**　　　　　　　　 **莊家**\n\`\`\`\n${hiddenCard()}\n\n${hiddenCard()}\n\`\`\``)]});
      await sleep(1400);
      const reaction=p.value===d.value?null:dealerReaction(p.value>d.value);
      const dogEvent=settlement.dog?'\n\n🐕 **贏錢隨機事件：博美犬叼著你贏來的金幣跑了！本局收益歸 0。**':'';
      const embed=new EmbedBuilder().setColor(color).setTitle('🃏 比大小｜開牌結果').setDescription(`**你的牌：${cardText(p)}**\n\`\`\`\n${playingCard(p)}\n\`\`\`\n**莊家牌：${cardText(d)}**\n\`\`\`\n${playingCard(d)}\n\`\`\`\n${result}${reaction?`\n\n**${reaction.quote}**`:''}${dogEvent}${titleLuckNotice(settlement)}\n\n結算：${payout?`獲得 ${fmt(settlement.credited)}`:`損失 ${fmt(bet)}`}\n金庫：${fmt(balance(g,u))}`);
      if(reaction) {
        const attachment=new AttachmentBuilder(reaction.path,{name:reaction.name});
        embed.setImage(`attachment://${reaction.name}`);
        return i.editReply({embeds:[embed],files:[attachment],components:settlement.dog?[dogChaseRow(u,settlement.stolen)]:[]});
      }
      return i.editReply({embeds:[embed]});
    }
    if(i.commandName==='賽馬') {
      const pick=i.options.getInteger('馬匹',true), finish=20, positions=[0,0,0,0];
      const frames=[];
      while(Math.max(...positions)<finish) {
        positions.forEach((_,n)=>positions[n]+=Math.floor(Math.random()*4)+1);
        frames.push([...positions]);
      }
      const winner=positions.indexOf(Math.max(...positions))+1;
      const payout=pick===winner?bet*4:0;
      const settlement=settleGamePayout(g,u,bet,payout,i.commandName,{allIn});
      await i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle('🏇 賽馬開始').setDescription(`你支持 **${pick} 號馬**｜下注 ${fmt(bet)}\n\n${raceTrack([0,0,0,0],finish)}`)]});
      for(const frame of frames.slice(0,12)) {
        await sleep(900);
        await i.editReply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle('🏇 賽馬進行中…').setDescription(`你支持 **${pick} 號馬**｜下注 ${fmt(bet)}\n\n${raceTrack(frame,finish)}`)]});
      }
      const result=pick===winner?`🎉 **${winner} 號馬獲勝，你猜中了！**`:`🏁 **${winner} 號馬獲勝**，你選的是 ${pick} 號馬。`;
      const awarded=Boolean(payout),reaction=dealerReaction(awarded);
      const dogEvent=settlement.dog?'\n\n🐕 **博美犬叼著你贏來的金幣跑了！本局收益歸 0。**':'';
      const embed=new EmbedBuilder().setColor(awarded?0x35C46A:0xD94A4A).setTitle('🏆 賽馬結果').setDescription(`${raceTrack(positions,finish)}\n\n${result}${dogEvent}${titleLuckNotice(settlement)}\n\n**${reaction.quote}**\n結算：${awarded?`獲得 ${fmt(settlement.credited)}`:`損失 ${fmt(bet)}`}\n金庫：${fmt(balance(g,u))}`).setImage(`attachment://${reaction.name}`);
      return i.editReply({embeds:[embed],files:[new AttachmentBuilder(reaction.path,{name:reaction.name})],components:settlement.dog?[dogChaseRow(u,settlement.stolen)]:[]});
    }
    let payout=0, text='', animatedGame=false, gameComponents=[];
    if(i.commandName==='角子機') {
      const symbols=['🍒','🍋','🔔','⭐','💎','7️⃣'];
      animatedGame=true;
      await i.reply({embeds:[new EmbedBuilder().setColor(0x9C27B0).setTitle('🎰 角子機轉動中…').setDescription('╔══════════╗\n║ ❔ │ ❔ │ ❔ ║\n╚══════════╝')]});
      for(let frame=0;frame<4;frame++) {
        await sleep(550);
        const rolling=Array.from({length:3},()=>symbols[Math.floor(Math.random()*symbols.length)]);
        await i.editReply({embeds:[new EmbedBuilder().setColor(frame%2?0xF5B942:0x9C27B0).setTitle('🎰 角子機轉動中…').setDescription(`╔══════════╗\n║ ${rolling.join(' │ ')} ║\n╚══════════╝\n${'▰'.repeat(frame+1)}${'▱'.repeat(3-frame)}`)]});
      }
      const reels=Array.from({length:3},()=>symbols[Math.floor(Math.random()*symbols.length)]);
      const counts=new Map(); reels.forEach(s=>counts.set(s,(counts.get(s)||0)+1));
      const best=Math.max(...counts.values());
      if(best===3) { payout=bet*(reels[0]==='7️⃣'?20:10); text='🎰 三個相同圖案！大獎！'; }
      else if(best===2) { payout=bet*2; text='🎰 兩個相同圖案，你贏了！'; }
      else text='🎰 圖案沒有連線。';
      text=`╔══════════╗\n║ ${reels.join(' │ ')} ║\n╚══════════╝\n${text}`;
    } else if(i.commandName==='大樂透') {
      const chosen=i.options.getInteger('幸運號碼',true), winning=Math.floor(Math.random()*49)+1;
      if(chosen===winning) { payout=bet*40; text='🎊 幸運號碼完全命中！'; } else text='本期沒有中獎。';
      text=`你的號碼：**${String(chosen).padStart(2,'0')}**\n開獎號碼：**${String(winning).padStart(2,'0')}**\n${text}`;
    } else if(i.commandName==='賓果') {
      const card=bingoSelection;
      const drawPool=Array.from({length:25},(_,n)=>n+1);
      for(let x=drawPool.length-1;x>0;x--){const y=Math.floor(Math.random()*(x+1));[drawPool[x],drawPool[y]]=[drawPool[y],drawPool[x]];}
      const drawn=new Set(drawPool.slice(0,12));
      const marked=card.map(n=>drawn.has(n));
      const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
      const bingo=lines.some(line=>line.every(index=>marked[index]));
      if(bingo){payout=bet*4;text='🎉 連成一線，BINGO！';} else text='沒有連成一線。';
      gameComponents=[0,1,2].map(row=>new ActionRowBuilder().addComponents(
        card.slice(row*3,row*3+3).map((number,column)=>{
          const index=row*3+column;
          return new ButtonBuilder().setCustomId(`bingo:${index}:${number}`).setLabel(String(number).padStart(2,'0')).setStyle(marked[index]?ButtonStyle.Success:ButtonStyle.Secondary);
        })
      ));
      text=`🔢 **你的賓果九宮格**\n綠色代表本期開出的號碼。\n\n${text}`;
    } else if(i.commandName==='射龍門') {
      let a=drawCard(),b=drawCard(); while(b.rank===a.rank)b=drawCard(); if(a.rank>b.rank)[a,b]=[b,a];
      const shot=drawCard(), inside=shot.rank>a.rank&&shot.rank<b.rank, post=shot.rank===a.rank||shot.rank===b.rank;
      if(inside){payout=bet*2;text='射中龍門！';} else if(post){text='撞柱！下注全失。';} else text='沒有射中。';
      text=`門牌：**${cardText(a)}｜${cardText(b)}**\n射牌：**${cardText(shot)}**\n${text}`;
    } else if(i.commandName==='大老二') {
      const deck=Array.from({length:52},(_,n)=>({rank:Math.floor(n/4),suit:n%4,value:Math.floor(n/4)*4+n%4}));
      for(let x=deck.length-1;x>0;x--){const y=Math.floor(Math.random()*(x+1));[deck[x],deck[y]]=[deck[y],deck[x]];}
      const hand=deck.slice(0,13).sort((a,b)=>a.value-b.value), top=hand.slice(-5);
      const threshold=40; const win=top.reduce((s,c)=>s+c.value,0)>=threshold*5;
      if(win){payout=bet*2;text='五張最高牌通過本局門檻，你獲勝！';} else text='本局未通過門檻。';
      text=`手牌：${hand.map(cardText).join(' ')}\n最高五張：**${top.map(cardText).join(' ')}**\n${text}`;
    }
    const settlement=settleGamePayout(g,u,bet,payout,i.commandName,{allIn});
    const now=balance(g,u);
    const isTie=payout===bet,isProfit=payout>bet,reaction=isTie?null:dealerReaction(isProfit);
    const dogEvent=settlement.dog?'\n\n🐕 **贏錢隨機事件：博美犬叼著你贏來的金幣跑了！本局收益歸 0。**':'';
    const embed=new EmbedBuilder().setColor(isProfit?0x35C46A:isTie?0xF5B942:0xD94A4A).setTitle(`🎲 ${i.commandName}`).setDescription(`${text}${reaction?`\n\n**${reaction.quote}**`:''}${dogEvent}${titleLuckNotice(settlement)}\n\n結算：${payout?`獲得 ${fmt(settlement.credited)}`:`損失 ${fmt(bet)}`}\n金庫：${fmt(now)}`);
    if(reaction) {
      embed.setImage(`attachment://${reaction.name}`);
      const payload={embeds:[embed],files:[new AttachmentBuilder(reaction.path,{name:reaction.name})],components:[...gameComponents,...(settlement.dog?[dogChaseRow(u,settlement.stolen)]:[])]};
      return animatedGame?i.editReply(payload):i.reply(payload);
    }
    const finalPayload={embeds:[embed],components:gameComponents};
    return animatedGame?i.editReply(finalPayload):i.reply(finalPayload);
  } catch(e) { const msg=`⚠️ ${e.message}`; if(i.replied||i.deferred) await i.followUp({content:msg,ephemeral:true}); else await i.reply({content:msg,ephemeral:true}); }
}
client.on('interactionCreate',i=>{
  if(i.inGuild()&&!i.user.bot&&!i.isAutocomplete()) recordCasinoPlayerActivity(i.guildId,i.user.id);
  if(i.inGuild()&&i.isChatInputCommand()&&!i.user.bot) {
    grantGamblerRoleForInteraction(i).catch(error=>console.error('賭徒身分組自動補發失敗 guild='+i.guildId+' user='+i.user.id+': '+error.message));
  }
  handleInteraction(i).catch(async error=>{
    console.error('未處理的 Discord 互動錯誤 type='+i.type+' id='+(i.customId||i.commandName||'unknown')+': '+(error.stack||error.message));
    if(!i.isRepliable?.()) return;
    try {
      if(i.deferred||i.replied) await i.followUp({content:'⚠️ 操作暫時失敗，請重新開啟面板後再試。',ephemeral:true});
      else await i.reply({content:'⚠️ 操作暫時失敗，請再試一次。',ephemeral:true});
    } catch(replyError) { console.error('互動錯誤備援回覆失敗: '+replyError.message); }
  });
});
let lastBankAnnouncement='';
const sundayVaultAnnouncementHours=new Set([12,14,16,18,20,22]);
const AUTONOMOUS_HOUSEKEEPING_HOUR=22;
const autonomousHousekeepingTasks=[
  {id:'fortune_glass',emoji:'🧽',title:'深夜自主巡邏｜賭桌亮到能照出明日財運',text:'今晚連一枚籌碼都沒敢吵醒大廳。機器人戴上白手套，把賭桌擦到連莊家都要先補妝。'},
  {id:'close_call_sweep',emoji:'🧹',title:'深夜自主巡邏｜正在搜刮地上的「差一點就贏」',text:'掃帚剛掃到角落，就發現三張落單的幸運貼紙和一張寫著「下把一定贏」的紙條。已收進失物招領，絕對不是獎池。'},
  {id:'legendary_mop',emoji:'🪣',title:'深夜自主巡邏｜拖地中，請勿把拖把當傳說裝備',text:'機器人用月光調配地板蠟，從大廳一路拖到輪盤旁。地板目前滑得能讓企鵝順利完成一圈賽馬。'},
  {id:'roulette_polish',emoji:'🎡',title:'深夜自主巡邏｜輪盤正在接受鏡面拋光',text:'輪盤反射出的光太亮，機器人差點以為自己中了頭獎。確認只是燈光，於是繼續擦。'},
  {id:'carpet_vacuum',emoji:'🌀',title:'深夜自主巡邏｜紅毯吸塵，吸走昨日的緊張',text:'吸塵器剛吸到一聲「啊我差一點全壓」，機器人已把那段回憶封存在集塵盒最底層。'},
  {id:'chip_alignment',emoji:'🪙',title:'深夜自主巡邏｜籌碼排隊，誰也不准插隊',text:'每一枚籌碼都被排成完美直線。第七枚想耍叛逆，已被溫柔地請回隊伍。'},
  {id:'slot_screen',emoji:'🕹️',title:'深夜自主巡邏｜老虎機螢幕擦到會眨眼',text:'機器人擦掉螢幕上的指紋，順手向三個櫻桃點頭致意；它們沒有回話，但看起來很有禮貌。'},
  {id:'chandelier_dust',emoji:'✨',title:'深夜自主巡邏｜水晶燈除塵，星星也得打卡',text:'梯子升到最高處時，機器人發現一粒灰塵正在假裝流星，仍依法請它離場。'},
  {id:'card_straighten',emoji:'🃏',title:'深夜自主巡邏｜撲克牌歸位，禁止私奔',text:'黑桃 A 和紅心 Q 被放回牌盒時還想牽手；機器人表示明天開局前再談感情。'},
  {id:'lobby_wax',emoji:'🛼',title:'深夜自主巡邏｜大廳打蠟，反光等級已超標',text:'地板亮到機器人看見自己的倒影，確認制服沒有沾灰後才滿意地點頭。'},
  {id:'lucky_note',emoji:'📝',title:'深夜自主巡邏｜整理幸運紙條與豪語',text:'角落找到「今天必翻本」和「最後一把」兩張紙條。機器人把它們摺好，交給明天的勇氣保管。'},
  {id:'door_handle',emoji:'🚪',title:'深夜自主巡邏｜門把消毒，迎接明日手氣',text:'每個門把都擦得發亮。機器人還在入口放了想像中的幸運光環，請放心，它不收費。'},
  {id:'vip_cushion',emoji:'🛋️',title:'深夜自主巡邏｜VIP 沙發除塵，保留尊榮屁股印',text:'靠墊被拍得蓬鬆如雲；只有那張最常被坐的椅子，似乎還在回味昨晚的豪氣。'},
  {id:'dice_rescue',emoji:'🎲',title:'深夜自主巡邏｜營救桌底迷路骰子',text:'機器人從桌下救出兩顆骰子。一顆說自己在探險，另一顆堅稱是在研究地心引力。'},
  {id:'bar_counter',emoji:'🍸',title:'深夜自主巡邏｜吧台拋光，檸檬也得站直',text:'吧台亮到能映出杯墊的心事。機器人把歪掉的檸檬片扶正，夜班秩序恢復。'},
  {id:'neon_tuning',emoji:'💡',title:'深夜自主巡邏｜霓虹招牌擦亮，晚安仍然閃爍',text:'招牌上的燈泡互相眨眼，機器人提醒它們：節能模式不是深情對望模式。'},
  {id:'poker_table',emoji:'♠️',title:'深夜自主巡邏｜撲克桌除屑，清空桌面情緒',text:'機器人把餅乾屑、紙屑和一點點不甘心都掃進畚箕，只留下明天再戰的空位。'},
  {id:'staircase_mop',emoji:'🪜',title:'深夜自主巡邏｜樓梯拖地，請慢走別滑成主角',text:'每一階都拖得乾淨俐落，機器人還貼上空氣警示牌：此處地板比運氣更滑。'},
  {id:'coin_lost_found',emoji:'🔎',title:'深夜自主巡邏｜失物招領發現一枚害羞硬幣',text:'硬幣躲在盆栽後面，說自己只是想安靜增值。機器人將它放回失物櫃，沒有算利息。'},
  {id:'speaker_dust',emoji:'🔊',title:'深夜自主巡邏｜音響除塵，連低音都喘口氣',text:'擦完最後一顆按鈕，音響輕輕播出一段不存在的掌聲。機器人鞠躬，假裝一切很正常。'},
  {id:'napkin_fold',emoji:'🧻',title:'深夜自主巡邏｜餐巾折成幸運小天鵝',text:'第八隻天鵝的脖子有點歪，機器人說這叫限量版，立刻被擺在最顯眼的位置。'},
  {id:'wheel_calibration',emoji:'🎯',title:'深夜自主巡邏｜輪盤邊框清潔，請勿詢問結果',text:'機器人用軟布繞著輪盤走了一圈，什麼數字都沒有偷看；它有職業操守，也沒有眼皮。'},
  {id:'towel_restock',emoji:'🧺',title:'深夜自主巡邏｜補滿毛巾，連毛巾都有編制',text:'每條毛巾都被摺成同一個角度。最旁邊那條想逃班，已被機器人安排到明天第一排。'},
  {id:'velvet_brush',emoji:'🪮',title:'深夜自主巡邏｜天鵝絨沙發除毛，貴賓感回來了',text:'滾筒黏走一根不明羽毛，機器人決定不追問它從哪裡來，夜班有夜班的默契。'},
  {id:'mirror_polish',emoji:'🪞',title:'深夜自主巡邏｜鏡子擦亮，照見的是自信不是餘額',text:'鏡面終於乾淨得能反射微笑。機器人對鏡子比了個讚，鏡子很配合地回了一個。'},
  {id:'air_filter',emoji:'🌬️',title:'深夜自主巡邏｜空調濾網清潔，清新到像新手村',text:'灰塵被請出通風管，冷氣送出一口清爽的風。連假想中的金主都說空氣不錯。'},
  {id:'red_carpet',emoji:'🟥',title:'深夜自主巡邏｜紅毯深層清潔，腳步聲已升級',text:'機器人把紅毯刷得柔順，明天每一步都會聽起來像剛贏完一場大局。'},
  {id:'broom_training',emoji:'🧹',title:'深夜自主巡邏｜掃帚排練圓舞曲',text:'左掃、右掃、轉身收屑。掃帚表演完畢，唯一的觀眾是角落那顆不肯離開的爆米花。'},
  {id:'floor_inspection',emoji:'🔍',title:'深夜自主巡邏｜地板巡檢，連灰塵都要出示證件',text:'機器人蹲下比對每一塊磁磚，發現一粒灰塵沒有通行證，已依法請它離開賭場。'},
  {id:'moonlight_wax',emoji:'🌙',title:'深夜自主巡邏｜月光地板蠟最後一層',text:'最後一筆蠟抹下去，月光剛好落進大廳。機器人宣布：今夜的地板，值得一張藝術照。'},
  {id:'closing_bow',emoji:'🎩',title:'深夜自主巡邏｜閉館鞠躬與明日開場彩排',text:'全場整理完畢，機器人對空椅子鞠躬三次。空椅子沒有鼓掌，但氣氛非常專業。'}
];
function autonomousHousekeepingTaskForDay(day) {
  const index=Number(day)-1;
  if(!Number.isInteger(index)||index<0||index>=autonomousHousekeepingTasks.length) throw new Error('自主清潔巡邏日期無效');
  return autonomousHousekeepingTasks[index];
}
function recordCasinoPlayerActivity(g,u,now=Date.now()) {
  if(!g||!u) return;
  db.prepare(`INSERT INTO casino_daily_player_activity(guild_id,day_key,last_activity_at) VALUES(?,?,?)
    ON CONFLICT(guild_id) DO UPDATE SET day_key=excluded.day_key,last_activity_at=excluded.last_activity_at`).run(g,taipeiDay(),now);
}
function casinoHadPlayerActivityToday(g,day=taipeiDay()) {
  return db.prepare('SELECT day_key FROM casino_daily_player_activity WHERE guild_id=?').get(g)?.day_key===day;
}
function taipeiClockParts() {
  return Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date()).map(part=>[part.type,part.value]));
}
async function runAutonomousHousekeeping() {
  const parts=taipeiClockParts(),hour=Number(parts.hour),minute=Number(parts.minute);
  if(hour!==AUTONOMOUS_HOUSEKEEPING_HOUR||minute>=5) return;
  const day=`${parts.year}-${parts.month}-${parts.day}`;
  for(const guildId of client.guilds.cache.keys()) {
    if(casinoHadPlayerActivityToday(guildId,day)) continue;
    const task=autonomousHousekeepingTaskForDay(parts.day);
    const claimed=db.prepare('INSERT OR IGNORE INTO casino_housekeeping_runs(guild_id,day_key,task_id,sent_at) VALUES(?,?,?,?)').run(guildId,day,task.id,Date.now());
    if(!claimed.changes) continue;
    try {
      const channel=await casinoAnnouncementChannel(guildId);
      if(!channel) throw new Error('找不到「賭場公告」文字頻道');
      const message=await channel.send({
        embeds:[new EmbedBuilder().setColor(0x5A9C83).setTitle(`${task.emoji} ${task.title}`).setDescription(`${task.text}\n\n🛎️ **夜班回報：賭場已整理完畢。**\n明天開門前，地板會比你的下注紀錄還乾淨。\n\n這只是夜間情境公告，不會改動任何玩家的金幣、體力、資產或遊戲進度。`).setFooter({text:`台北時間 ${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}｜每日最多一次`}).setTimestamp()],
        allowedMentions:{parse:[]}
      });
      if(channel.type===ChannelType.GuildAnnouncement) {
        try { await message.crosspost(); }
        catch(error) { console.error(`自主清潔公告發布失敗 guild=${guildId}: ${error.message}`); }
      }
      console.log(`自主清潔巡邏完成 guild=${guildId} channel=${channel.id} task=${task.id} day=${day}`);
    } catch(error) {
      db.prepare('DELETE FROM casino_housekeeping_runs WHERE guild_id=? AND day_key=?').run(guildId,day);
      console.error(`自主清潔巡邏傳送失敗 guild=${guildId}: ${error.message}`);
    }
  }
}
async function announceTomorrowBank() {
  const parts=taipeiClockParts();
  const day=`${parts.year}-${parts.month}-${parts.day}`;
  if(parts.hour!=='12'||Number(parts.minute)>=5||lastBankAnnouncement===day) return;
  lastBankAnnouncement=day;
  const tomorrow=hotBankFor(1),rows=db.prepare('SELECT guild_id,channel_id FROM announcement_channels').all();
  for(const row of rows) {
    try {
      const channel=await client.channels.fetch(row.channel_id);
      if(channel?.isTextBased()) await channel.send({embeds:[new EmbedBuilder().setColor(0xD4AF37).setTitle('📰 明日大量入金情報更新').setDescription(`情報指出，明日將有大量金幣存入：\n\n**${heistBanks[tomorrow.id].name}**\n\n明日成功搶劫該銀行，團隊總獎池 **×2**。`)]});
    } catch(e) { console.error(`銀行情報公告失敗 guild=${row.guild_id}: ${e.message}`); }
  }
}
async function announceSundayCasinoVault() {
  const parts=taipeiClockParts(),hour=Number(parts.hour),minute=Number(parts.minute);
  if(parts.weekday!=='Sun'||!sundayVaultAnnouncementHours.has(hour)||minute>=5) return;
  const slot=`${parts.year}-${parts.month}-${parts.day}T${String(hour).padStart(2,'0')}:00`;
  const rows=db.prepare(`SELECT guild_id,channel_id FROM heist_announcement_channels
    UNION ALL
    SELECT info.guild_id,info.channel_id FROM announcement_channels info
    WHERE NOT EXISTS (SELECT 1 FROM heist_announcement_channels heist WHERE heist.guild_id=info.guild_id)`).all();
  for(const row of rows) {
    const claimed=db.prepare('INSERT OR IGNORE INTO scheduled_announcements(guild_id,kind,slot) VALUES(?,?,?)').run(row.guild_id,'sunday_casino_vault',slot);
    if(!claimed.changes) continue;
    try {
      const channel=await client.channels.fetch(row.channel_id);
      if(!channel?.isTextBased()||typeof channel.send!=='function') throw new Error('設定的頻道不是可發送訊息的文字頻道');
      const current=casinoVaultBalance(row.guild_id),loot=Math.floor(current*CASINO_VAULT_LOOT_RATE);
      const message=await channel.send({embeds:[new EmbedBuilder().setColor(0xFFD700).setTitle('🚨 週日賭場中央寶庫｜即時情報').setDescription(`目前賭場中央寶庫總額：**${fmt(current)}**\n目前可供搶劫金額（${Math.round(CASINO_VAULT_LOOT_RATE*100)}%）：**${fmt(loot)}**\n強化保全：**基礎成功率 2%｜最終上限 ${CASINO_VAULT_MAX_SUCCESS_RATE}%｜額外逃脫壓力 -${CASINO_SECURITY_ESCAPE_PENALTY}%**\n\n🎰 賭場中央寶庫今日開放團隊搶劫。寶庫金額會隨玩家消費與成功搶劫即時變動。`).setFooter({text:`台北時間 ${String(hour).padStart(2,'0')}:00 定時情報`}).setTimestamp()]});
      if(channel.type===ChannelType.GuildAnnouncement) {
        try { await message.crosspost(); }
        catch(error) { console.error(`週日賭場寶庫公告發布失敗 guild=${row.guild_id}: ${error.message}`); }
      }
    } catch(error) {
      db.prepare('DELETE FROM scheduled_announcements WHERE guild_id=? AND kind=? AND slot=?').run(row.guild_id,'sunday_casino_vault',slot);
      console.error(`週日賭場寶庫公告傳送失敗 guild=${row.guild_id} channel=${row.channel_id}: ${error.message}`);
    }
  }
}
client.once('clientReady',()=>{
  console.log(`已登入：${client.user.tag}`);
  syncGamblerRoles().catch(error=>console.error('啟動賭徒身分組同步失敗：'+error.message));
  setInterval(announceTomorrowBank,60000);
  setInterval(announceSundayCasinoVault,60000);
  setInterval(()=>runAutonomousHousekeeping().catch(error=>console.error(`自主清潔巡邏排程失敗：${error.message}`)),60000);
  setInterval(notifyCompletedAirlineFlights,60000);
  setInterval(notifyCompletedTransportOperations,60000);
  setInterval(notifyPendingAllInHeroUnlocks,60000);
  setInterval(()=>notifyPendingCasinoAllIns().catch(error=>console.error(`待補發歐印警報失敗：${error.message}`)),60000);
  setInterval(expireWebJengaGames,60000);
  setInterval(()=>processAssetAuctions().catch(error=>console.error(`限時資產拍賣排程失敗：${error.message}`)),60000);
  setInterval(()=>{
    try { processBlackMarketAuctions(); }
    catch(error) { console.error(`黑市拍賣結算排程失敗：${error.message}`); }
  },60000);
  announceTomorrowBank();
  announceSundayCasinoVault();
  runAutonomousHousekeeping().catch(error=>console.error(`啟動自主清潔巡邏失敗：${error.message}`));
  notifyCompletedAirlineFlights();
  notifyCompletedTransportOperations();
  notifyPendingAllInHeroUnlocks();
  notifyPendingCasinoAllIns().catch(error=>console.error(`啟動補發歐印警報失敗：${error.message}`));
  expireWebJengaGames();
  processAssetAuctions().catch(error=>console.error(`啟動限時資產拍賣失敗：${error.message}`));
  try { processBlackMarketAuctions(); }
  catch(error) { console.error(`啟動黑市拍賣結算失敗：${error.message}`); }
});
function activitySignature(value) {
  return createHmac('sha256',ACTIVITY_SIGNING_SECRET).update(value).digest('base64url');
}
function vehicleActivityToken(guildId,userId,assetId) {
  if(!ACTIVITY_SIGNING_SECRET) return null;
  const payload=Buffer.from(JSON.stringify({guildId,userId,assetId,exp:Date.now()+15*60*1000})).toString('base64url');
  return `${payload}.${activitySignature(payload)}`;
}
function vehicleActivityUrl(guildId,userId,assetId) {
  const token=vehicleActivityToken(guildId,userId,assetId);
  return ACTIVITY_PUBLIC_URL&&token?`${ACTIVITY_PUBLIC_URL}/?session=${encodeURIComponent(token)}`:null;
}
function appearanceActivityToken(guildId,userId,channelId) {
  if(!ACTIVITY_SIGNING_SECRET) return null;
  const payload=Buffer.from(JSON.stringify({kind:'appearance',guildId,userId,channelId,exp:Date.now()+15*60*1000})).toString('base64url');
  return `${payload}.${activitySignature(payload)}`;
}
function appearanceActivityUrl(guildId,userId,channelId) {
  if(!CHARACTER_STYLE_SYSTEM_ENABLED) return null;
  const token=appearanceActivityToken(guildId,userId,channelId);
  return ACTIVITY_PUBLIC_URL&&token?`${ACTIVITY_PUBLIC_URL}/appearance?session=${encodeURIComponent(token)}`:null;
}
function appearanceAdminActivityToken(guildId,userId) {
  if(!ACTIVITY_SIGNING_SECRET) return null;
  const payload=Buffer.from(JSON.stringify({kind:'appearance_admin',guildId,userId,exp:Date.now()+15*60*1000})).toString('base64url');
  return `${payload}.${activitySignature(payload)}`;
}
function appearanceAdminActivityUrl(guildId,userId) {
  const token=appearanceAdminActivityToken(guildId,userId);
  return ACTIVITY_PUBLIC_URL&&token?`${ACTIVITY_PUBLIC_URL}/appearance-admin?session=${encodeURIComponent(token)}`:null;
}
function gameActivityToken(guildId,userId,channelId) {
  if(!ACTIVITY_SIGNING_SECRET) return null;
  const payload=Buffer.from(JSON.stringify({kind:'game',guildId,userId,channelId,exp:Date.now()+30*60*1000})).toString('base64url');
  return `${payload}.${activitySignature(payload)}`;
}
function gameActivityUrl(guildId,userId,channelId) {
  const token=gameActivityToken(guildId,userId,channelId);
  return ACTIVITY_PUBLIC_URL&&token?`${ACTIVITY_PUBLIC_URL}/game?session=${encodeURIComponent(token)}`:null;
}
function scratchActivityToken(guildId,userId,ticketId,expiresAt) {
  if(!ACTIVITY_SIGNING_SECRET) return null;
  const payload=Buffer.from(JSON.stringify({kind:'scratch',guildId,userId,ticketId,exp:expiresAt})).toString('base64url');
  return `${payload}.${activitySignature(payload)}`;
}
function scratchActivityUrl(guildId,userId,ticketId,expiresAt) {
  const token=scratchActivityToken(guildId,userId,ticketId,expiresAt);
  return ACTIVITY_PUBLIC_URL&&token?`${ACTIVITY_PUBLIC_URL}/scratch?session=${encodeURIComponent(token)}`:null;
}
function jengaActivityToken(guildId,userId,gameId,expiresAt) {
  if(!ACTIVITY_SIGNING_SECRET) return null;
  const payload=Buffer.from(JSON.stringify({kind:'jenga',guildId,userId,gameId,exp:expiresAt})).toString('base64url');
  return `${payload}.${activitySignature(payload)}`;
}
function jengaActivityUrl(guildId,userId,gameId,expiresAt) {
  const token=jengaActivityToken(guildId,userId,gameId,expiresAt);
  return ACTIVITY_PUBLIC_URL&&token?`${ACTIVITY_PUBLIC_URL}/jenga?session=${encodeURIComponent(token)}`:null;
}
function clawActivityToken(guildId,userId,gameId,expiresAt) {
  if(!ACTIVITY_SIGNING_SECRET) return null;
  const payload=Buffer.from(JSON.stringify({kind:'claw',guildId,userId,gameId,exp:expiresAt})).toString('base64url');
  return `${payload}.${activitySignature(payload)}`;
}
function clawActivityUrl(guildId,userId,gameId,expiresAt) {
  const token=clawActivityToken(guildId,userId,gameId,expiresAt);
  return ACTIVITY_PUBLIC_URL&&token?`${ACTIVITY_PUBLIC_URL}/claw?session=${encodeURIComponent(token)}`:null;
}
function parseScratchActivityToken(token) {
  if(!ACTIVITY_SIGNING_SECRET||typeof token!=='string') throw new Error('刮刮卡連結無效');
  const [payload,signature,...extra]=token.split('.');
  if(!payload||!signature||extra.length) throw new Error('刮刮卡連結格式錯誤');
  const expected=Buffer.from(activitySignature(payload)),received=Buffer.from(signature);
  if(expected.length!==received.length||!timingSafeEqual(expected,received)) throw new Error('刮刮卡連結驗證失敗');
  const session=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(session.kind!=='scratch'||!session.guildId||!session.userId||!session.ticketId||!session.exp) throw new Error('刮刮卡資料不完整');
  return session;
}
function parseJengaActivityToken(token) {
  if(!ACTIVITY_SIGNING_SECRET||typeof token!=='string') throw new Error('堆積木連結無效');
  const [payload,signature,...extra]=token.split('.');
  if(!payload||!signature||extra.length) throw new Error('堆積木連結格式錯誤');
  const expected=Buffer.from(activitySignature(payload)),received=Buffer.from(signature);
  if(expected.length!==received.length||!timingSafeEqual(expected,received)) throw new Error('堆積木連結驗證失敗');
  const session=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(session.kind!=='jenga'||!session.guildId||!session.userId||!session.gameId||!session.exp) throw new Error('堆積木資料不完整');
  return session;
}
function parseVehicleActivityToken(token) {
  if(!ACTIVITY_SIGNING_SECRET||typeof token!=='string') throw new Error('改裝連結無效');
  const [payload,signature,...extra]=token.split('.');
  if(!payload||!signature||extra.length) throw new Error('改裝連結格式錯誤');
  const expected=Buffer.from(activitySignature(payload)),received=Buffer.from(signature);
  if(expected.length!==received.length||!timingSafeEqual(expected,received)) throw new Error('改裝連結驗證失敗');
  const session=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(!session.guildId||!session.userId||!session.assetId||!session.exp||session.exp<Date.now()) throw new Error('改裝連結已過期，請回到 Discord 重新使用 `/改裝`');
  return session;
}
function parseAppearanceActivityToken(token) {
  if(!CHARACTER_STYLE_SYSTEM_ENABLED) throw new Error('角色造型系統目前暫時關閉維護中');
  if(!ACTIVITY_SIGNING_SECRET||typeof token!=='string') throw new Error('造型網站連結無效');
  const [payload,signature,...extra]=token.split('.');
  if(!payload||!signature||extra.length) throw new Error('造型網站連結格式錯誤');
  const expected=Buffer.from(activitySignature(payload)),received=Buffer.from(signature);
  if(expected.length!==received.length||!timingSafeEqual(expected,received)) throw new Error('造型網站連結驗證失敗');
  const session=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(session.kind!=='appearance'||!session.guildId||!session.userId||!session.channelId||!session.exp||session.exp<Date.now()) throw new Error('造型網站連結已過期，請回到 Discord 重新使用 `/玩家 造型`');
  return session;
}
function parseClawActivityToken(token) {
  if(!ACTIVITY_SIGNING_SECRET||typeof token!=='string') throw new Error('夾娃娃機連結無效');
  const [payload,signature,...extra]=token.split('.');
  if(!payload||!signature||extra.length) throw new Error('夾娃娃機連結格式錯誤');
  const expected=Buffer.from(activitySignature(payload)),received=Buffer.from(signature);
  if(expected.length!==received.length||!timingSafeEqual(expected,received)) throw new Error('夾娃娃機連結驗證失敗');
  const session=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(session.kind!=='claw'||!session.guildId||!session.userId||!session.gameId||!session.exp) throw new Error('夾娃娃機資料不完整');
  return session;
}
async function parseAppearanceAdminActivityToken(token) {
  if(!ACTIVITY_SIGNING_SECRET||typeof token!=='string') throw new Error('管理員造型後台連結無效');
  const [payload,signature,...extra]=token.split('.');
  if(!payload||!signature||extra.length) throw new Error('管理員造型後台連結格式錯誤');
  const expected=Buffer.from(activitySignature(payload)),received=Buffer.from(signature);
  if(expected.length!==received.length||!timingSafeEqual(expected,received)) throw new Error('管理員造型後台連結驗證失敗');
  const session=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(session.kind!=='appearance_admin'||!session.guildId||!session.userId||!session.exp||session.exp<Date.now()) throw new Error('管理員造型後台連結已過期，請回到 Discord 重新使用 `/造型後台`');
  const guild=await client.guilds.fetch(session.guildId),member=await guild.members.fetch(session.userId);
  if(!member.permissions.has(PermissionFlagsBits.Administrator)) throw new Error('只有 Discord 管理員可以使用造型後台');
  return session;
}
function parseGameActivityToken(token) {
  if(!ACTIVITY_SIGNING_SECRET||typeof token!=='string') throw new Error('網頁遊戲連結無效');
  const [payload,signature,...extra]=token.split('.');
  if(!payload||!signature||extra.length) throw new Error('網頁遊戲連結格式錯誤');
  const expected=Buffer.from(activitySignature(payload)),received=Buffer.from(signature);
  if(expected.length!==received.length||!timingSafeEqual(expected,received)) throw new Error('網頁遊戲連結驗證失敗');
  const session=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(session.kind!=='game'||!session.guildId||!session.userId||!session.channelId||!session.exp||session.exp<Date.now()) throw new Error('網頁遊戲連結已過期，請回到 Discord 重新使用 `/玩家 遊戲`');
  return session;
}
function activityCatalog(category,assetId) {
  return Object.entries(vehicleModCatalog[category].options).map(([id,option])=>({id,name:vehicleModOptionName(assetId,category,id),price:option.price||0}));
}
function activityPayload(session) {
  const {guildId,userId,assetId}=session,asset=assetCatalog[assetId];
  if(!asset||!vehicleHasVisualMods(assetId)) throw new Error('這輛車尚未完成圖片改裝素材');
  const owned=assetQuantity(guildId,userId,assetId);
  if(!owned) throw new Error('這輛車已不在你的車庫');
  const mods=vehicleMods(guildId,userId,assetId),selections=vehicleModSelections(guildId,userId,assetId);
  return {
    player:{userId,balance:ensureWallet(guildId,userId)},
    vehicle:{assetId,name:asset.name,rarity:asset.rarity||'一般',current:selections,totalSpent:mods.total_spent||0},
    catalog:{paint:activityCatalog('paint',assetId),widebody:activityCatalog('widebody',assetId),wheels:activityCatalog('wheels',assetId)},
    expiresAt:session.exp
  };
}
async function appearancePayload(session) {
  const g=session.guildId,u=session.userId,user=await client.users.fetch(u),equipped=equippedCharacterStyle(g,u),legacy=playerAppearance(g,u),background=cosmeticById[legacy.background];
  return {
    player:{userId:u,name:user.globalName||user.username,avatar:user.displayAvatarURL({extension:'png',size:256}),balance:ensureWallet(g,u)},
    characters:characterCosmetics.map(character=>({
      id:character.id,name:character.name,theme:character.theme,icon:character.icon,price:character.price,owned:ownsCosmetic(g,u,character.id),
      styles:[characterBaseStyle(character),...characterUploadedStyles(g,character.id)]
    })),
    equipped:{characterId:equipped.character.id,styleId:equipped.style.id},
    backgroundImage:background?.image?`/appearance/backgrounds/${background.image}`:null,
    homeUrl:gameActivityUrl(g,u,session.channelId),
    expiresAt:session.exp
  };
}
async function appearanceAdminPayload(session) {
  const user=await client.users.fetch(session.userId);
  return {
    admin:{userId:session.userId,name:user.globalName||user.username,avatar:user.displayAvatarURL({extension:'png',size:128})},
    characters:characterCosmetics.map(character=>({
      id:character.id,name:character.name,theme:character.theme,baseImage:`/appearance/characters/${character.image}`,
      styles:characterUploadedStyles(session.guildId,character.id,{includeInactive:true})
    })),
    limits:{maxBytes:8*1024*1024,types:['image/png','image/jpeg','image/webp']},expiresAt:session.exp
  };
}
function webGameTransportPayload(g,u) {
  const now=Date.now(),airline=airlineCompany(g,u),flights=airlineFlights(g,u);
  const airlineCompleted=flights.filter(flight=>flight.completes_at<=now).length;
  const businesses=WEB_TRANSPORT_TYPES.map(type=>{
    if(type.id==='airline') {
      return {
        ...type,registered:Boolean(airline),companyName:airline?.company_name||null,
        level:airline?enterpriseLevel(airline):0,
        status:!airline?'尚未註冊':airlineCompleted?'有航班可領取':flights.length?`${flights.length} 架航班執飛中`:'待命中',
        active:flights.length,completed:airlineCompleted
      };
    }
    const company=businessTransportCompany(g,u,type.id),operation=businessTransportOperation(g,u,type.id);
    return {
      ...type,registered:Boolean(company),companyName:company?.company_name||null,
      level:company?enterpriseLevel(company):0,
      station:company?.station_id?assetCatalog[company.station_id]?.name||company.station_id:null,
      route:operation?.route_id?transportRoutes[operation.route_id]?.name||operation.route_id:company?.route_id?transportRoutes[company.route_id]?.name||company.route_id:null,
      status:!company?'尚未註冊':operation?(operation.completes_at<=now?'營運完成，可領取':'營運中'):'待命中',
      completesAt:operation?.completes_at||null
    };
  });
  return businesses;
}
function webGameGarageBonus(asset) {
  if(asset.trainRevenueBonus) return `鐵路營收 +${Math.round(asset.trainRevenueBonus*100)}%`;
  if(asset.truckRevenueBonus) return `貨運營收 +${Math.round(asset.truckRevenueBonus*100)}%`;
  if(asset.buff==='getaway') return '撤離成功率增益';
  if(asset.buff==='work') return '合法工作收益增益';
  if(asset.buff==='casino') return '賭場派彩增益';
  if(asset.buff==='stamina') return '每日體力增益';
  if(asset.buff==='discount') return '商城折扣增益';
  return null;
}
function webGameGaragePayload(g,u) {
  ensureStarterTrain(g,u);
  const owned=assetsOf(g,u).map(row=>({row,asset:assetCatalog[row.asset_id]})).filter(entry=>entry.asset);
  const groups=WEB_GARAGE_GROUPS.map(group=>{
    const items=owned.filter(entry=>group.categories.includes(entry.asset.category)).map(({row,asset})=>{
      const image=asset.image||asset.images?.[0]||null;
      return {
        id:row.asset_id,name:asset.name,category:asset.category,rarity:asset.rarity||'一般',quantity:Number(row.quantity)||0,
        value:(Number(asset.price)||0)*(Number(row.quantity)||0),bonus:webGameGarageBonus(asset),
        image:image?`/assets/${image.split('/').map(encodeURIComponent).join('/')}`:null
      };
    }).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name,'zh-Hant'));
    return {...group,count:items.reduce((sum,item)=>sum+item.quantity,0),kinds:items.length,items};
  });
  return {count:groups.reduce((sum,group)=>sum+group.count,0),kinds:groups.reduce((sum,group)=>sum+group.kinds,0),groups};
}
function ensureWebRealEstateStarterPlot(g,u) {
  db.prepare('INSERT OR IGNORE INTO web_real_estate_plots(guild_id,user_id,plot_no,unlocked_at) VALUES(?,?,1,?)').run(g,u,Date.now());
}
function webRealEstatePlotRow(g,u,plotNo) {
  return db.prepare('SELECT * FROM web_real_estate_plots WHERE guild_id=? AND user_id=? AND plot_no=?').get(g,u,plotNo)||null;
}
function webRealEstatePlotDefinition(plotNo) {
  const value=Number(plotNo),plot=WEB_REAL_ESTATE_PLOTS.find(item=>item.no===value);
  if(!Number.isInteger(value)||!plot) throw new Error('城市地塊不存在');
  return plot;
}
function webRealEstateBuildingDefinition(buildingId) {
  const id=String(buildingId||''),building=WEB_REAL_ESTATE_BUILDINGS[id];
  if(!building) throw new Error('請選擇有效的建築');
  return {id,...building};
}
function webRealEstateRepairCost(building,condition) {
  const missing=100-Math.max(40,Math.min(100,Number(condition)||100));
  return missing?Math.max(10_000,Math.round(building.cost*.035*missing/10)):0;
}
function webRealEstateUpkeep(row,building) {
  const today=taipeiDay(),week=propertyBusinessWeek(),scale=1+(Math.max(1,Number(row.level)||1)-1)*.12;
  const charges=[];
  if(row.maintenance_day!==today) charges.push({kind:'web_property_maintenance',label:'建築維修',amount:Math.round(building.cost*.002*scale)});
  if(row.insurance_day!==today) charges.push({kind:'web_property_insurance',label:'營運保險',amount:Math.round(building.cost*.001*scale)});
  if(row.license_week!==week) charges.push({kind:'web_property_license',label:'公司牌照續期',amount:Math.round(building.cost*.0015*scale)});
  return {today,week,charges,total:charges.reduce((sum,item)=>sum+item.amount,0)};
}
function unlockWebRealEstatePlot(g,u,plotNo) {
  ensureWebRealEstateStarterPlot(g,u);
  const plot=webRealEstatePlotDefinition(plotNo);
  if(plot.no===1||webRealEstatePlotRow(g,u,plot.no)) throw new Error('這塊土地已經解鎖');
  if(!webRealEstatePlotRow(g,u,plot.no-1)) throw new Error('請先解鎖前一塊土地');
  db.exec('BEGIN IMMEDIATE');
  try {
    if(webRealEstatePlotRow(g,u,plot.no)) throw new Error('這塊土地已經解鎖');
    changeBalanceUnlocked(g,u,-plot.price,'web_property_land',u,`城市建設｜購買 ${plot.name}`);
    db.prepare('INSERT INTO web_real_estate_plots(guild_id,user_id,plot_no,unlocked_at) VALUES(?,?,?,?)').run(g,u,plot.no,Date.now());
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return plot;
}
function buildWebRealEstate(g,u,plotNo,buildingId) {
  const plot=webRealEstatePlotDefinition(plotNo),building=webRealEstateBuildingDefinition(buildingId),row=webRealEstatePlotRow(g,u,plot.no);
  if(!row) throw new Error('請先購買這塊土地');
  if(row.building_id) throw new Error('這塊土地已經有建築');
  const now=Date.now(),completesAt=now+building.buildMs;
  db.exec('BEGIN IMMEDIATE');
  try {
    const fresh=webRealEstatePlotRow(g,u,plot.no);
    if(!fresh||fresh.building_id) throw new Error('地塊狀態已改變，請重新整理');
    changeBalanceUnlocked(g,u,-building.cost,'web_property_construction',u,`城市建設｜${building.name}`);
    db.prepare(`UPDATE web_real_estate_plots SET building_id=?,level=1,condition=100,construction_started_at=?,construction_completes_at=?,updated_at=CURRENT_TIMESTAMP
      WHERE guild_id=? AND user_id=? AND plot_no=?`).run(building.id,now,completesAt,g,u,plot.no);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return {plot,building,completesAt};
}
function startWebRealEstateOperation(g,u,plotNo) {
  const plot=webRealEstatePlotDefinition(plotNo),row=webRealEstatePlotRow(g,u,plot.no);
  if(!row?.building_id) throw new Error('這塊土地還沒有可營運的建築');
  if(Date.now()<Number(row.construction_completes_at||0)) throw new Error('建築仍在施工中');
  if(row.operation_completes_at) throw new Error('目前已有一筆營運案進行中');
  if(jailRemaining(g,u)||hospitalRemaining(g,u)) throw new Error('你目前無法管理房地產事業');
  const building=webRealEstateBuildingDefinition(row.building_id),upkeep=webRealEstateUpkeep(row,building),totalCost=building.operationCost+upkeep.total;
  const event=WEB_REAL_ESTATE_EVENTS[Math.floor(Math.random()*WEB_REAL_ESTATE_EVENTS.length)];
  const revenue=webRealEstateRevenue(building,Number(row.level),Number(row.condition),event.multiplier);
  const now=Date.now(),completesAt=now+building.operationMs,conditionAfter=Math.max(40,Number(row.condition)-(5+Math.floor(Math.random()*8)));
  db.exec('BEGIN IMMEDIATE');
  try {
    const fresh=webRealEstatePlotRow(g,u,plot.no);
    if(!fresh||fresh.operation_completes_at) throw new Error('營運狀態已改變，請重新整理');
    for(const charge of upkeep.charges) changeBalanceUnlocked(g,u,-charge.amount,charge.kind,u,`${building.name}｜${charge.label}`);
    changeBalanceUnlocked(g,u,-building.operationCost,'web_property_operation',u,`${building.name}｜${building.kind}營運成本`);
    db.prepare(`UPDATE web_real_estate_plots SET condition=?,operation_started_at=?,operation_completes_at=?,operation_revenue=?,operation_cost=?,operation_event_id=?,maintenance_day=?,insurance_day=?,license_week=?,updated_at=CURRENT_TIMESTAMP
      WHERE guild_id=? AND user_id=? AND plot_no=?`).run(conditionAfter,now,completesAt,revenue,totalCost,event.id,upkeep.today,upkeep.today,upkeep.week,g,u,plot.no);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return {plot,building,event,revenue,totalCost,completesAt};
}
function claimWebRealEstateRevenue(g,u,plotNo) {
  const plot=webRealEstatePlotDefinition(plotNo);
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=webRealEstatePlotRow(g,u,plot.no);
    if(!row?.operation_completes_at||!Number.isSafeInteger(Number(row.operation_revenue))) throw new Error('目前沒有可領取的營收');
    if(Date.now()<row.operation_completes_at) throw new Error('本期營運尚未完成');
    const revenue=Number(row.operation_revenue),building=webRealEstateBuildingDefinition(row.building_id);
    const next=changeBalanceUnlocked(g,u,revenue,'web_property_revenue',u,`${building.name}｜${building.kind}收入`);
    db.prepare(`UPDATE web_real_estate_plots SET operation_started_at=NULL,operation_completes_at=NULL,operation_revenue=NULL,operation_cost=NULL,operation_event_id=NULL,total_collected=total_collected+?,updated_at=CURRENT_TIMESTAMP
      WHERE guild_id=? AND user_id=? AND plot_no=?`).run(revenue,g,u,plot.no);
    db.exec('COMMIT');
    return {plot,building,revenue,next};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function upgradeWebRealEstate(g,u,plotNo) {
  const plot=webRealEstatePlotDefinition(plotNo),row=webRealEstatePlotRow(g,u,plot.no);
  if(!row?.building_id) throw new Error('這塊土地還沒有建築');
  if(Date.now()<Number(row.construction_completes_at||0)||row.operation_completes_at) throw new Error('施工或營運期間無法升級');
  const building=webRealEstateBuildingDefinition(row.building_id),cost=webRealEstateUpgradeCost(building,Number(row.level));
  if(cost===null) throw new Error('這棟建築已達最高等級');
  db.exec('BEGIN IMMEDIATE');
  try {
    const fresh=webRealEstatePlotRow(g,u,plot.no);
    if(!fresh||fresh.level!==row.level||fresh.operation_completes_at) throw new Error('建築狀態已改變，請重新整理');
    changeBalanceUnlocked(g,u,-cost,'web_property_upgrade',u,`${building.name}｜升級 Lv.${Number(row.level)+1}`);
    db.prepare('UPDATE web_real_estate_plots SET level=level+1,condition=MIN(100,condition+10),updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND plot_no=?').run(g,u,plot.no);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return {plot,building,cost};
}
function repairWebRealEstate(g,u,plotNo) {
  const plot=webRealEstatePlotDefinition(plotNo),row=webRealEstatePlotRow(g,u,plot.no);
  if(!row?.building_id) throw new Error('這塊土地還沒有建築');
  if(row.operation_completes_at) throw new Error('營運期間無法進行全面維修');
  const building=webRealEstateBuildingDefinition(row.building_id),cost=webRealEstateRepairCost(building,row.condition);
  if(!cost) throw new Error('建築狀況良好，不需要維修');
  db.exec('BEGIN IMMEDIATE');
  try {
    const fresh=webRealEstatePlotRow(g,u,plot.no),freshCost=fresh?webRealEstateRepairCost(building,fresh.condition):0;
    if(!fresh||fresh.operation_completes_at) throw new Error('建築狀態已改變，請重新整理');
    if(!freshCost||freshCost!==cost) throw new Error('建築狀況已更新，請重新整理');
    changeBalanceUnlocked(g,u,-cost,'web_property_repair',u,`${building.name}｜全面維修`);
    db.prepare('UPDATE web_real_estate_plots SET condition=100,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=? AND plot_no=?').run(g,u,plot.no);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  return {plot,building,cost};
}
function ensureWebCity(g,u) {
  const now=Date.now();
  db.prepare('INSERT OR IGNORE INTO web_city_states(guild_id,user_id,tiles_json,last_tick_at) VALUES(?,?,?,?)')
    .run(g,u,JSON.stringify(createWebCityTiles()),now);
  return db.prepare('SELECT * FROM web_city_states WHERE guild_id=? AND user_id=?').get(g,u);
}
function webCityTileHasRoad(tiles,tile) {
  return tiles.some(other=>other.type==='road'&&Math.abs(other.x-tile.x)+Math.abs(other.y-tile.y)===1);
}
function simulateWebCity(g,u) {
  const row=ensureWebCity(g,u),now=Date.now(),ticks=Math.min(288,Math.max(0,Math.floor((now-Number(row.last_tick_at))/WEB_CITY_TICK_MS)));
  const tiles=JSON.parse(row.tiles_json);let addedTax=0;
  for(let tick=0;tick<ticks;tick++) {
    let remainingPower=webCityStats(tiles).powerSupply;
    for(const tile of tiles) {
      if(!['residential','commercial','industrial'].includes(tile.type)) continue;
      const active=webCityTileHasRoad(tiles,tile)&&remainingPower>0;
      if(active) {
        remainingPower--;
        if(!tile.level) { tile.level=1;tile.occupancy=4; }
        else {
          const capacity=[0,18,45,90][tile.level];
          tile.occupancy=Math.min(capacity,(tile.occupancy||0)+Math.max(2,Math.ceil(capacity*.14)));
          if(tile.occupancy>=capacity&&tile.level<3) tile.level++;
        }
      } else tile.occupancy=Math.max(0,(tile.occupancy||0)-2);
    }
    const stats=webCityStats(tiles),gross=stats.population*90+stats.jobs*75;
    const upkeep=stats.roads*120+stats.parks*900+Math.floor(stats.powerSupply/30)*6000;
    addedTax+=Math.max(0,Math.floor(gross*stats.happiness/100)-upkeep);
  }
  if(ticks) db.prepare(`UPDATE web_city_states SET tiles_json=?,unclaimed_tax=unclaimed_tax+?,last_tick_at=?,updated_at=CURRENT_TIMESTAMP
    WHERE guild_id=? AND user_id=?`).run(JSON.stringify(tiles),addedTax,now,g,u);
  return db.prepare('SELECT * FROM web_city_states WHERE guild_id=? AND user_id=?').get(g,u);
}
function buildWebCityTiles(g,u,toolId,requestedCells) {
  const tool=WEB_CITY_TOOLS[String(toolId||'')];
  if(!tool) throw new Error('請選擇有效的城市建設工具');
  const cells=Array.isArray(requestedCells)?requestedCells:[];
  if(!cells.length||cells.length>30) throw new Error('每次可建設 1 至 30 格');
  const unique=new Map();
  for(const cell of cells) {
    const x=Number(cell?.x),y=Number(cell?.y);
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=WEB_CITY_SIZE||y>=WEB_CITY_SIZE) throw new Error('城市座標無效');
    unique.set(`${x}:${y}`,{x,y});
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=simulateWebCity(g,u),tiles=JSON.parse(row.tiles_json),changed=[];
    for(const cell of unique.values()) {
      const tile=tiles.find(item=>item.x===cell.x&&item.y===cell.y);
      if(toolId==='bulldoze'?(tile.type!=='grass'):(tile.type==='grass')) changed.push(tile);
    }
    if(!changed.length) throw new Error(toolId==='bulldoze'?'選取範圍沒有可拆除設施':'只能在空地上進行建設');
    const totalCost=tool.cost*changed.length;
    changeBalanceUnlocked(g,u,-totalCost,toolId==='bulldoze'?'web_city_bulldoze':'web_city_build',u,`城市建設｜${tool.name} ×${changed.length}`);
    for(const tile of changed) Object.assign(tile,{type:toolId==='bulldoze'?'grass':toolId,level:toolId==='power'||toolId==='park'?1:0,occupancy:0});
    db.prepare('UPDATE web_city_states SET tiles_json=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(JSON.stringify(tiles),g,u);
    db.exec('COMMIT');
    return {tool,cells:changed.length,totalCost};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function claimWebCityTax(g,u) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=simulateWebCity(g,u),amount=Number(row.unclaimed_tax||0);
    if(!Number.isSafeInteger(amount)||amount<=0) throw new Error('目前沒有可領取的城市稅收');
    const next=changeBalanceUnlocked(g,u,amount,'web_city_tax',u,'金光海灣｜城市稅收');
    db.prepare('UPDATE web_city_states SET unclaimed_tax=0,total_tax=total_tax+?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=? AND user_id=?').run(amount,g,u);
    db.exec('COMMIT');
    return {amount,next};
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
function webCityPayload(g,u) {
  const row=simulateWebCity(g,u),tiles=JSON.parse(row.tiles_json),stats=webCityStats(tiles);
  const population=stats.population,level=population>=2500?6:population>=1200?5:population>=500?4:population>=180?3:population>=50?2:1;
  return {size:WEB_CITY_SIZE,tiles,stats:{...stats,level},tools:Object.entries(WEB_CITY_TOOLS).map(([id,tool])=>({id,...tool})),unclaimedTax:Number(row.unclaimed_tax||0),totalTax:Number(row.total_tax||0),nextTickAt:Number(row.last_tick_at)+WEB_CITY_TICK_MS};
}
async function webRealEstatePayload(session) {
  const g=session.guildId,u=session.userId;ensureWebRealEstateStarterPlot(g,u);
  const user=await client.users.fetch(u),now=Date.now();
  const plots=WEB_REAL_ESTATE_PLOTS.map(plot=>{
    const row=webRealEstatePlotRow(g,u,plot.no),building=row?.building_id?webRealEstateBuildingDefinition(row.building_id):null;
    const event=row?.operation_event_id?WEB_REAL_ESTATE_EVENTS.find(item=>item.id===row.operation_event_id)||null:null;
    const phase=!row?'locked':!building?'vacant':now<Number(row.construction_completes_at||0)?'building':row.operation_completes_at?(now>=row.operation_completes_at?'collect':'operating'):'ready';
    return {...plot,unlocked:Boolean(row),phase,building:building?{...building,level:Number(row.level),condition:Number(row.condition),upgradeCost:webRealEstateUpgradeCost(building,Number(row.level)),repairCost:webRealEstateRepairCost(building,Number(row.condition))}:null,constructionCompletesAt:row?.construction_completes_at||null,operation:row?.operation_completes_at?{completesAt:row.operation_completes_at,revenue:Number(row.operation_revenue),cost:Number(row.operation_cost),event}:null,totalCollected:Number(row?.total_collected||0)};
  });
  return {version:WEB_GAME_VERSION,player:{name:user.globalName||user.username,avatar:user.displayAvatarURL({extension:'png',size:128}),balance:ensureWallet(g,u)},city:webCityPayload(g,u),plots,buildings:Object.entries(WEB_REAL_ESTATE_BUILDINGS).map(([id,item])=>({id,...item})),summary:{unlocked:plots.filter(item=>item.unlocked).length,built:plots.filter(item=>item.building).length,totalCollected:plots.reduce((sum,item)=>sum+item.totalCollected,0)},homeUrl:gameActivityUrl(g,u,session.channelId),expiresAt:session.exp};
}
async function webGamePayload(session) {
  const g=session.guildId,u=session.userId,user=await client.users.fetch(u);
  const coins=ensureWallet(g,u),currentStamina=stamina(g,u),maxStamina=staminaMax(g,u);
  const achievementState=syncAchievements(g,u),assetSummary=summarizeWebAssets(assetsOf(g,u),assetCatalog);
  const appearance=playerAppearance(g,u),equippedStyle=equippedCharacterStyle(g,u),character=equippedStyle.character,background=cosmeticById[appearance.background];
  const achievements=achievementDefinitions.map(item=>{
    const done=achievementState.unlocked.has(item.id);
    if(item.hidden&&!done) return {id:item.id,name:'❔ 隱藏成就',description:'達成特殊條件後才會揭曉',done:false,hidden:true,progress:null};
    const current=Math.min(achievementState.stats[item.metric]||0,item.target);
    return {id:item.id,name:item.name,description:item.description,rarity:item.rarity||'一般',done,hidden:false,current,target:item.target,progress:item.progressText?item.progressText(achievementState.stats):`${fmt(current)}/${fmt(item.target)}`};
  });
  return {
    version:WEB_GAME_VERSION,
    player:{
      userId:u,name:user.globalName||user.username,avatar:user.displayAvatarURL({extension:'png',size:256}),
      balance:coins,debt:debt(g,u),title:playerTitle(g,u),rank:profileRank(coins),
      stamina:currentStamina,maxStamina,dailyStaminaAvailable:!dailyStaminaRestoreClaimed(g,u)
    },
    appearance:{
      character:character?.name||'黑金首席荷官',characterImage:equippedStyle.style.image,
      background:background?.name||'黑金至尊廳',backgroundImage:background?.image?`/appearance/backgrounds/${background.image}`:null,
      summary:appearanceSummary(g,u)
    },
    assets:assetSummary,
    garage:webGameGaragePayload(g,u),
    achievements:{unlocked:achievementState.unlocked.size,total:achievementDefinitions.length,items:achievements},
    transport:webGameTransportPayload(g,u),
    dailyBuff:todayBuff(),
    modules:WEB_GAME_MODULES.map(module=>module.id==='appearance'&&!CHARACTER_STYLE_SYSTEM_ENABLED?{
      ...module,state:'coming',description:'角色造型系統暫時維護中',href:'#'
    }:{
      ...module,
      href:module.id==='appearance'?'#':module.id==='real-estate'?`${ACTIVITY_PUBLIC_URL}/real-estate?session=${encodeURIComponent(gameActivityToken(g,u,session.channelId))}`:module.id==='mahjong'?`${ACTIVITY_PUBLIC_URL}/mahjong`:`#${module.id}`
    }),
    expiresAt:session.exp
  };
}
function activityJson(response,status,data) {
  response.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
  response.end(JSON.stringify(data));
}
const ACTIVITY_STATIC_ROOT=resolve('activity/public');
const ACTIVITY_ASSET_ROOT=resolve('assets');
const activityStaticTypes={
  '.html':'text/html; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg',
  '.png':'image/png',
  '.webp':'image/webp',
  '.gif':'image/gif',
  '.svg':'image/svg+xml',
  '.ico':'image/x-icon'
};
function serveActivityStatic(request,response,url) {
  if(!['GET','HEAD'].includes(request.method||'')) return false;
  const routeFiles={'/':'index.html','/mahjong':'mahjong.html','/scratch':'scratch.html','/jenga':'jenga.html','/claw':'claw.html','/appearance':'style.html','/appearance-admin':'appearance-admin.html','/game':'game.html','/heist':'heist.html','/real-estate':'real-estate.html'};
  const assetRequest=url.pathname.startsWith('/assets/'),styleRequest=url.pathname.startsWith('/appearance-styles/'),root=assetRequest?ACTIVITY_ASSET_ROOT:styleRequest?resolve(CHARACTER_STYLE_ROOT,'..'):ACTIVITY_STATIC_ROOT;
  const relative=assetRequest?decodeURIComponent(url.pathname.slice('/assets/'.length)):routeFiles[url.pathname]||decodeURIComponent(url.pathname).replace(/^\/+/,'');
  if(!relative||relative.startsWith('api/')||relative.startsWith('activity/')) return false;
  const file=resolve(root,relative);
  if(file!==root&&!file.startsWith(`${root}${sep}`)) return false;
  if(!existsSync(file)||!statSync(file).isFile()) return false;
  const type=activityStaticTypes[extname(file).toLowerCase()]||'application/octet-stream';
  const cacheControl=type.startsWith('text/html')?'no-store':'public, max-age=3600';
  response.writeHead(200,{
    'content-type':type,
    'content-length':statSync(file).size,
    'cache-control':cacheControl,
    'x-content-type-options':'nosniff',
    'referrer-policy':'no-referrer'
  });
  if(request.method==='HEAD') response.end();
  else createReadStream(file).pipe(response);
  return true;
}
function webScratchTicket(session,{allowExpiredSettled=true}={}) {
  const row=db.prepare('SELECT * FROM web_scratch_tickets WHERE ticket_id=? AND guild_id=? AND user_id=?').get(session.ticketId,session.guildId,session.userId);
  if(!row) throw new Error('找不到這張刮刮卡，請回到 Discord 重新購買');
  if(row.status!=='settled'&&row.expires_at<Date.now()) throw new Error('這張刮刮卡已經過期');
  if(!allowExpiredSettled&&session.exp<Date.now()) throw new Error('這張刮刮卡連結已經過期');
  return row;
}
function webScratchPublic(row) {
  const settled=row.status==='settled';
  return {
    ticketId:row.ticket_id,
    serial:row.ticket_id.replace(/-/g,'').slice(0,12).toUpperCase(),
    bet:row.bet,
    icons:JSON.parse(row.icons_json),
    status:settled?'settled':'pending',
    expiresAt:row.expires_at,
    result:settled&&row.result_json?JSON.parse(row.result_json):null,
    dogChaseAvailable:settled&&row.dog_chase_status==='available'
  };
}
function webScratchState(token) {
  const session=parseScratchActivityToken(token),row=webScratchTicket(session);
  return webScratchPublic(row);
}
function webScratchSettle(token,scratchedPercent) {
  if(Number(scratchedPercent)!==100) throw new Error('必須完整刮開 100% 才能派獎');
  const session=parseScratchActivityToken(token);
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=webScratchTicket(session,{allowExpiredSettled:false});
    if(row.status==='settled') {
      db.exec('COMMIT');
      return webScratchPublic(row);
    }
    const claimed=db.prepare("UPDATE web_scratch_tickets SET status='settling' WHERE ticket_id=? AND status='pending'").run(row.ticket_id);
    if(claimed.changes!==1) throw new Error('這張刮刮卡正在結算，請稍後再試');
    const settlement=settleGamePayout(row.guild_id,row.user_id,row.bet,row.payout,'刮刮樂',{balanceChanger:changeBalanceUnlocked,allIn:row.all_in===1});
    const result={
      won:row.payout>0,
      basePayout:row.payout,
      credited:settlement.credited,
      balance:balance(row.guild_id,row.user_id),
      dog:settlement.dog,
      dogStolen:settlement.stolen||0,
      titleNotice:titleLuckNotice(settlement).trim(),
      message:row.payout
        ? `🎉 中獎！實際獲得 ${fmt(settlement.credited)} 金幣`
        : `這次沒有中獎，損失 ${fmt(row.bet)} 金幣`
    };
    db.prepare(`UPDATE web_scratch_tickets
      SET status='settled',result_json=?,dog_stolen=?,dog_chase_status=?,settled_at=CURRENT_TIMESTAMP
      WHERE ticket_id=?`).run(JSON.stringify(result),settlement.stolen||0,settlement.dog?'available':'none',row.ticket_id);
    db.exec('COMMIT');
    return webScratchPublic(db.prepare('SELECT * FROM web_scratch_tickets WHERE ticket_id=?').get(row.ticket_id));
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function webScratchChase(token) {
  const session=parseScratchActivityToken(token);
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=webScratchTicket(session,{allowExpiredSettled:false});
    if(row.status!=='settled'||row.dog_chase_status!=='available'||row.dog_stolen<=0) throw new Error('目前沒有可以追趕的博美犬');
    db.prepare("UPDATE web_scratch_tickets SET dog_chase_status='processing' WHERE ticket_id=?").run(row.ticket_id);
    const success=Math.random()<0.50;
    let message,amount=0,hospitalText='';
    if(success) {
      const before=balance(row.guild_id,row.user_id),after=changeBalanceUnlocked(row.guild_id,row.user_id,row.dog_stolen,'payout',row.user_id,'刮刮樂：追上博美犬拿回金幣');
      amount=after-before;
      message=`追趕成功！拿回 ${fmt(amount)} 金幣`;
    } else {
      const medicalFee=Math.min(200,balance(row.guild_id,row.user_id));
      if(medicalFee) changeBalanceUnlocked(row.guild_id,row.user_id,-medicalFee,'medical',row.user_id,'刮刮樂：追博美犬被咬傷醫療費');
      const hospitalEvent=applyHospitalRandomEvent(row.guild_id,row.user_id,{balanceChanger:changeBalanceUnlocked});
      amount=medicalFee;
      hospitalText=hospitalEvent.text||'';
      message=`追趕失敗，支付 ${fmt(medicalFee)} 金幣醫療費`;
    }
    const result=JSON.parse(row.result_json||'{}');
    result.dogChase={success,amount,message,hospitalText,balance:balance(row.guild_id,row.user_id)};
    result.balance=balance(row.guild_id,row.user_id);
    db.prepare("UPDATE web_scratch_tickets SET dog_chase_status='done',result_json=? WHERE ticket_id=?").run(JSON.stringify(result),row.ticket_id);
    db.exec('COMMIT');
    return webScratchPublic(db.prepare('SELECT * FROM web_scratch_tickets WHERE ticket_id=?').get(row.ticket_id));
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function webJengaBlocks(pulls) {
  return jengaRoundBlocks(pulls).map((block,index)=>({
    index,
    position:['左側','中間','右側'][index],
    name:block.name,
    emoji:block.emoji,
    risk:Number((block.risk*100).toFixed(0)),
    bonus:block.bonus
  }));
}
function webJengaRow(session) {
  const row=db.prepare('SELECT * FROM web_jenga_games WHERE game_id=? AND guild_id=? AND user_id=?').get(session.gameId,session.guildId,session.userId);
  if(!row) throw new Error('找不到這場堆積木，請回到 Discord 重新開始');
  return row;
}
function webJengaPublic(row) {
  const result=row.result_json?JSON.parse(row.result_json):null;
  return {
    gameId:row.game_id,
    serial:row.game_id.replace(/-/g,'').slice(0,12).toUpperCase(),
    bet:row.bet,
    pulls:row.pulls,
    riskBonus:Number(row.risk_bonus||0),
    multiplier:jengaCurrentMultiplier({pulls:row.pulls,riskBonus:Number(row.risk_bonus||0)}),
    blocks:row.status==='pending'?JSON.parse(row.blocks_json):[],
    status:row.status,
    scene:result?.outcome==='collapsed'||result?.outcome==='expired'?'collapsed':row.pulls?'wobble':'stable',
    expiresAt:row.expires_at,
    balance:balance(row.guild_id,row.user_id),
    result,
    dogChaseAvailable:row.status==='settled'&&row.dog_chase_status==='available'
  };
}
function webJengaFinalize(row,outcome) {
  const won=['cash','completed'].includes(outcome);
  const multiplier=jengaCurrentMultiplier({pulls:row.pulls,riskBonus:Number(row.risk_bonus||0)});
  const payout=won?Math.floor(row.bet*multiplier):0;
  const settlement=settleGamePayout(row.guild_id,row.user_id,row.bet,payout,'抽積木',{balanceChanger:changeBalanceUnlocked,allIn:row.all_in===1});
  const result={
    outcome,
    won,
    completed:outcome==='completed',
    pulls:row.pulls,
    multiplier,
    basePayout:payout,
    credited:settlement.credited,
    balance:balance(row.guild_id,row.user_id),
    dog:settlement.dog,
    dogStolen:settlement.stolen||0,
    titleNotice:titleLuckNotice(settlement).trim(),
    message:outcome==='collapsed'
      ? `高塔倒塌，本局損失 ${fmt(row.bet)} 金幣`
      : outcome==='expired'
        ? `遊戲逾時，本局下注 ${fmt(row.bet)} 金幣視為放棄`
        : outcome==='completed'
          ? `完成六次抽取！實際獲得 ${fmt(settlement.credited)} 金幣`
          : `安全收手！實際獲得 ${fmt(settlement.credited)} 金幣`
  };
  db.prepare(`UPDATE web_jenga_games
    SET pulls=?,risk_bonus=?,status='settled',result_json=?,dog_stolen=?,dog_chase_status=?,updated_at=?,settled_at=CURRENT_TIMESTAMP
    WHERE game_id=?`).run(row.pulls,Number(row.risk_bonus||0),JSON.stringify(result),settlement.stolen||0,settlement.dog?'available':'none',Date.now(),row.game_id);
  return db.prepare('SELECT * FROM web_jenga_games WHERE game_id=?').get(row.game_id);
}
function webJengaState(token) {
  const session=parseJengaActivityToken(token);
  db.exec('BEGIN IMMEDIATE');
  try {
    let row=webJengaRow(session);
    if(row.status==='pending'&&(row.expires_at<Date.now()||session.exp<Date.now())) row=webJengaFinalize(row,'expired');
    const result=webJengaPublic(row);
    db.exec('COMMIT');
    return result;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function webJengaPull(token,blockIndex,expectedPulls) {
  const session=parseJengaActivityToken(token);
  db.exec('BEGIN IMMEDIATE');
  try {
    let row=webJengaRow(session);
    if(row.status!=='pending') {
      const result=webJengaPublic(row);
      db.exec('COMMIT');
      return result;
    }
    if(row.expires_at<Date.now()||session.exp<Date.now()) {
      row=webJengaFinalize(row,'expired');
      const result=webJengaPublic(row);
      db.exec('COMMIT');
      return result;
    }
    if(Number(expectedPulls)!==row.pulls) throw new Error('遊戲狀態已更新，請重新整理後再選擇積木');
    const blocks=JSON.parse(row.blocks_json),index=Number(blockIndex),block=blocks[index];
    if(!Number.isInteger(index)||!block) throw new Error('找不到這塊積木');
    if(Math.random()<block.risk/100) {
      row=webJengaFinalize(row,'collapsed');
    } else {
      const pulls=row.pulls+1,riskBonus=Number((Number(row.risk_bonus||0)+Number(block.bonus||0)).toFixed(2));
      row={...row,pulls,risk_bonus:riskBonus};
      if(pulls>=jengaPayoutMultipliers.length) row=webJengaFinalize(row,'completed');
      else {
        db.prepare('UPDATE web_jenga_games SET pulls=?,risk_bonus=?,blocks_json=?,updated_at=? WHERE game_id=?')
          .run(pulls,riskBonus,JSON.stringify(webJengaBlocks(pulls)),Date.now(),row.game_id);
        row=db.prepare('SELECT * FROM web_jenga_games WHERE game_id=?').get(row.game_id);
      }
    }
    const result=webJengaPublic(row);
    db.exec('COMMIT');
    return result;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function webJengaCash(token,expectedPulls) {
  const session=parseJengaActivityToken(token);
  db.exec('BEGIN IMMEDIATE');
  try {
    let row=webJengaRow(session);
    if(row.status!=='pending') {
      const result=webJengaPublic(row);
      db.exec('COMMIT');
      return result;
    }
    if(row.expires_at<Date.now()||session.exp<Date.now()) row=webJengaFinalize(row,'expired');
    else {
      if(Number(expectedPulls)!==row.pulls) throw new Error('遊戲狀態已更新，請重新整理後再收手');
      if(row.pulls<1) throw new Error('至少成功抽出一塊積木才能收手');
      row=webJengaFinalize(row,'cash');
    }
    const result=webJengaPublic(row);
    db.exec('COMMIT');
    return result;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function webJengaChase(token) {
  const session=parseJengaActivityToken(token);
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=webJengaRow(session);
    if(row.status!=='settled'||row.dog_chase_status!=='available'||row.dog_stolen<=0) throw new Error('目前沒有可以追趕的博美犬');
    db.prepare("UPDATE web_jenga_games SET dog_chase_status='processing',updated_at=? WHERE game_id=?").run(Date.now(),row.game_id);
    const success=Math.random()<0.50;
    let message,amount=0,hospitalText='';
    if(success) {
      const before=balance(row.guild_id,row.user_id),after=changeBalanceUnlocked(row.guild_id,row.user_id,row.dog_stolen,'payout',row.user_id,'抽積木：追上博美犬拿回金幣');
      amount=after-before;
      message=`追趕成功！拿回 ${fmt(amount)} 金幣`;
    } else {
      const medicalFee=Math.min(200,balance(row.guild_id,row.user_id));
      if(medicalFee) changeBalanceUnlocked(row.guild_id,row.user_id,-medicalFee,'medical',row.user_id,'抽積木：追博美犬被咬傷醫療費');
      const hospitalEvent=applyHospitalRandomEvent(row.guild_id,row.user_id,{balanceChanger:changeBalanceUnlocked});
      amount=medicalFee;
      hospitalText=hospitalEvent.text||'';
      message=`追趕失敗，支付 ${fmt(medicalFee)} 金幣醫療費`;
    }
    const result=JSON.parse(row.result_json||'{}');
    result.dogChase={success,amount,message,hospitalText,balance:balance(row.guild_id,row.user_id)};
    result.balance=balance(row.guild_id,row.user_id);
    db.prepare("UPDATE web_jenga_games SET dog_chase_status='done',result_json=?,updated_at=? WHERE game_id=?").run(JSON.stringify(result),Date.now(),row.game_id);
    const response=webJengaPublic(db.prepare('SELECT * FROM web_jenga_games WHERE game_id=?').get(row.game_id));
    db.exec('COMMIT');
    return response;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function expireWebJengaGames() {
  const expired=db.prepare("SELECT * FROM web_jenga_games WHERE status='pending' AND expires_at<=? ORDER BY expires_at LIMIT 50").all(Date.now());
  for(const candidate of expired) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const row=db.prepare("SELECT * FROM web_jenga_games WHERE game_id=? AND status='pending'").get(candidate.game_id);
      if(row&&row.expires_at<=Date.now()) webJengaFinalize(row,'expired');
      db.exec('COMMIT');
    } catch(error) {
      db.exec('ROLLBACK');
      console.error(`堆積木逾時結算失敗 game=${candidate.game_id}: ${error.message}`);
    }
  }
}
const CLAW_MACHINE_COST=25000;
const CLAW_MACHINE_STAMINA=5;
const CLAW_MACHINE_DURATION_MS=10*60*1000;
const CLAW_MACHINE_PRECISION_BONUS=0.06;
const CLAW_MACHINE_MAX_GRIP_CHANCE=0.82;
const clawPrizePools={
  ammo:[
    {assetId:'ammo_pistol',min:3,max:8},
    {assetId:'ammo_shotgun',min:2,max:6},
    {assetId:'ammo_rifle',min:2,max:6},
    {assetId:'ammo_sniper',min:2,max:5}
  ],
  weapon:[
    {assetId:'weapon_pistol'},{assetId:'weapon_glock17'},{assetId:'weapon_shotgun'},
    {assetId:'weapon_kar98k'},{assetId:'weapon_ak47'},{assetId:'weapon_m4a1'},{assetId:'weapon_m24_sws'}
  ],
  vehicle:[
    {assetId:'sedan'},{assetId:'toyota_vios_2003'},{assetId:'suzuki_every'},
    {assetId:'toyota_hilux_gr'},{assetId:'rocket_bunny_rx7'}
  ],
  property:[
    {assetId:'studio'},{assetId:'apartment'},{assetId:'villa'},{assetId:'casino_suite'}
  ]
};
const clawTypeMeta={
  ammo:{label:'彈藥補給',emoji:'📦',rarity:'常見',grip:0.72},
  weapon:{label:'武器收藏',emoji:'🔫',rarity:'稀有',grip:0.50},
  vehicle:{label:'車輛大獎',emoji:'🚗',rarity:'史詩',grip:0.32},
  property:{label:'房產頭獎',emoji:'🏠',rarity:'傳說',grip:0.14}
};
function clawPrizeEntry(type,g,u,used=new Set()) {
  const available=(clawPrizePools[type]||[]).filter(entry=>{
    const asset=assetCatalog[entry.assetId];
    return asset&&!used.has(entry.assetId)&&!(asset.unique&&assetQuantity(g,u,entry.assetId)>0);
  });
  const source=available.length?available:(clawPrizePools[type]||[]).filter(entry=>assetCatalog[entry.assetId]);
  const entry=source[Math.floor(Math.random()*source.length)];
  if(!entry) throw new Error('夾娃娃機獎品尚未完成設定');
  used.add(entry.assetId);
  const quantity=entry.max?Math.floor(Math.random()*(entry.max-entry.min+1))+entry.min:1;
  return {assetId:entry.assetId,quantity,type};
}
function clawMachinePrizes(g,u) {
  const used=new Set(),types=['ammo','weapon','vehicle','property'];
  while(types.length<8) {
    const roll=Math.random();
    types.push(roll<0.42?'ammo':roll<0.72?'weapon':roll<0.91?'vehicle':'property');
  }
  const prizes=types.map(type=>clawPrizeEntry(type,g,u,used));
  for(let index=prizes.length-1;index>0;index--) {
    const other=Math.floor(Math.random()*(index+1));
    [prizes[index],prizes[other]]=[prizes[other],prizes[index]];
  }
  const positions=[11,22,33,44,56,67,78,89];
  return prizes.map((prize,index)=>({...prize,prizeId:randomUUID(),x:positions[index]+(Math.random()*2-1),grip:clawTypeMeta[prize.type].grip}));
}
function clawPrizePublic(prize) {
  const asset=assetCatalog[prize.assetId],meta=clawTypeMeta[prize.type];
  const image=asset?.image||asset?.images?.[0]||null;
  return {
    prizeId:prize.prizeId,
    assetId:prize.assetId,
    name:asset?.name||prize.assetId,
    quantity:prize.quantity,
    type:prize.type,
    typeLabel:meta?.label||'神秘獎品',
    emoji:meta?.emoji||'🎁',
    rarity:meta?.rarity||'神秘',
    x:Number(prize.x),
    image:image?`/assets/${image.split('/').map(encodeURIComponent).join('/')}`:null
  };
}
function webClawRow(session) {
  const row=db.prepare('SELECT * FROM web_claw_games WHERE game_id=? AND guild_id=? AND user_id=?').get(session.gameId,session.guildId,session.userId);
  if(!row) throw new Error('找不到這台夾娃娃機，請回到 Discord 重新開始');
  return row;
}
function webClawPublic(row) {
  const result=row.result_json?JSON.parse(row.result_json):null;
  return {
    gameId:row.game_id,
    serial:row.game_id.replace(/-/g,'').slice(0,12).toUpperCase(),
    cost:row.cost,
    status:row.status,
    clawX:Number(row.claw_x||50),
    prizes:JSON.parse(row.prizes_json).map(clawPrizePublic),
    expiresAt:row.expires_at,
    balance:balance(row.guild_id,row.user_id),
    result:result?{...result,prize:result.prize?clawPrizePublic(result.prize):null}:null
  };
}
function webClawExpire(row) {
  const result={outcome:'expired',won:false,message:`操作時間結束，本次 ${fmt(row.cost)} 金幣機台費視為放棄`};
  db.prepare("UPDATE web_claw_games SET status='expired',result_json=?,settled_at=CURRENT_TIMESTAMP WHERE game_id=? AND status='pending'").run(JSON.stringify(result),row.game_id);
  return db.prepare('SELECT * FROM web_claw_games WHERE game_id=?').get(row.game_id);
}
function webClawState(token) {
  const session=parseClawActivityToken(token);
  db.exec('BEGIN IMMEDIATE');
  try {
    let row=webClawRow(session);
    if(row.status==='pending'&&(row.expires_at<Date.now()||session.exp<Date.now())) row=webClawExpire(row);
    const result=webClawPublic(row);
    db.exec('COMMIT');
    return result;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function webClawDrop(token,requestedX) {
  const session=parseClawActivityToken(token),clawX=Number(requestedX);
  if(!Number.isFinite(clawX)||clawX<5||clawX>95) throw new Error('落爪位置無效');
  db.exec('BEGIN IMMEDIATE');
  try {
    let row=webClawRow(session);
    if(row.status!=='pending') {
      const result=webClawPublic(row);
      db.exec('COMMIT');
      return result;
    }
    if(row.expires_at<Date.now()||session.exp<Date.now()) {
      row=webClawExpire(row);
      const result=webClawPublic(row);
      db.exec('COMMIT');
      return result;
    }
    const prizes=JSON.parse(row.prizes_json),catchRadius=7.5;
    const nearest=prizes.reduce((best,prize)=>{
      const distance=Math.abs(Number(prize.x)-clawX);
      return !best||distance<best.distance?{prize,distance}:best;
    },null);
    const target=nearest&&nearest.distance<=catchRadius?nearest:null;
    const gripChance=target?Math.min(CLAW_MACHINE_MAX_GRIP_CHANCE,Number(target.prize.grip)+(1-target.distance/catchRadius)*CLAW_MACHINE_PRECISION_BONUS):0;
    let won=Boolean(target&&Math.random()<gripChance),awarded=target?.prize||null;
    if(won&&assetCatalog[awarded.assetId]?.unique&&assetQuantity(row.guild_id,row.user_id,awarded.assetId)>0) {
      awarded={...clawPrizeEntry('ammo',row.guild_id,row.user_id),prizeId:awarded.prizeId,x:awarded.x,grip:clawTypeMeta.ammo.grip};
    }
    if(won&&awarded) {
      addAssetQuantity(row.guild_id,row.user_id,awarded.assetId,awarded.quantity);
      ensureAssetBuff(row.guild_id,row.user_id,awarded.assetId);
      db.prepare('INSERT INTO ledger(guild_id,user_id,delta,balance_after,kind,actor_id,reason) VALUES(?,?,?,?,?,?,?)')
        .run(row.guild_id,row.user_id,0,balance(row.guild_id,row.user_id),'asset_prize',row.user_id,`夾娃娃機獲得 ${assetCatalog[awarded.assetId].name} ×${awarded.quantity}`);
    }
    const outcome=!target?'missed':won?'won':'slipped';
    const result={
      outcome,won,clawX:Number(clawX.toFixed(2)),accuracy:target?Number(Math.max(0,100-target.distance/catchRadius*100).toFixed(0)):0,
      prize:won?awarded:target?.prize||null,
      message:won
        ? `成功夾到 ${assetCatalog[awarded.assetId].name} ×${awarded.quantity}，已直接放入你的資產庫`
        : target?`爪子碰到獎品，但在出口前鬆脫了`:`落爪位置沒有對準任何獎品`
    };
    db.prepare("UPDATE web_claw_games SET status='settled',claw_x=?,selected_prize_id=?,won=?,result_json=?,settled_at=CURRENT_TIMESTAMP WHERE game_id=? AND status='pending'")
      .run(clawX,target?.prize.prizeId||null,won?1:0,JSON.stringify(result),row.game_id);
    row=db.prepare('SELECT * FROM web_claw_games WHERE game_id=?').get(row.game_id);
    const response=webClawPublic(row);
    db.exec('COMMIT');
    return response;
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
const WEB_MAHJONG_TILES=['1萬','2萬','3萬','4萬','5萬','6萬','7萬','8萬','9萬','1筒','2筒','3筒','4筒','5筒','6筒','7筒','8筒','9筒','1條','2條','3條','4條','5條','6條','7條','8條','9條','東','南','西','北','中','發','白'];
const webMahjongBots=['春風','夏雨','秋月'];
const webMahjongShuffle=list=>{const result=[...list];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;};
function webMahjongCanMeld(counts,needed) {
  const index=counts.findIndex(count=>count>0);
  if(index<0) return needed===0;
  if(needed<=0) return false;
  if(counts[index]>=3) { counts[index]-=3; if(webMahjongCanMeld(counts,needed-1)) { counts[index]+=3; return true; } counts[index]+=3; }
  const start=Math.floor(index/9)*9;
  if(index<27&&index<=start+6&&counts[index+1]>0&&counts[index+2]>0) {
    counts[index]--;counts[index+1]--;counts[index+2]--;
    if(webMahjongCanMeld(counts,needed-1)) { counts[index]++;counts[index+1]++;counts[index+2]++; return true; }
    counts[index]++;counts[index+1]++;counts[index+2]++;
  }
  return false;
}
function webMahjongWin(hand,melds=[]) {
  const needed=5-melds.length;
  if(needed<0||hand.length!==needed*3+2) return false;
  const counts=WEB_MAHJONG_TILES.map(tile=>hand.filter(value=>value===tile).length);
  for(let index=0;index<counts.length;index++) if(counts[index]>=2) {
    counts[index]-=2;
    if(webMahjongCanMeld(counts,needed)) { counts[index]+=2; return true; }
    counts[index]+=2;
  }
  return false;
}
function webMahjongTai(game,playerId,method='self',winningTile='') {
  const hand=[...(game.hands[playerId]||[]),...(winningTile?[winningTile]:[])],melds=game.melds?.[playerId]||[],all=[...hand,...melds.flat()];
  const details=[],add=(name,value)=>{details.push({name,value});};
  if(method==='self') add('自摸',1);
  if(game.players?.[game.dealer??0]?.id===playerId) add('莊家',1);
  if((game.flowers?.[playerId]||[]).length) add('花牌',game.flowers[playerId].length);
  const suits=new Set(all.filter(tile=>WEB_MAHJONG_TILES.indexOf(tile)<27).map(tile=>Math.floor(WEB_MAHJONG_TILES.indexOf(tile)/9)));
  const hasHonors=all.some(tile=>WEB_MAHJONG_TILES.indexOf(tile)>=27);
  if(suits.size===1&&!hasHonors) add('清一色',8);
  else if(suits.size===1&&hasHonors) add('混一色',4);
  const counts=new Map();all.forEach(tile=>counts.set(tile,(counts.get(tile)||0)+1));
  if([...counts.values()].filter(value=>value>=3).length>=5) add('碰碰胡',4);
  if(!melds.length) add('門清',1);
  const tai=details.reduce((total,item)=>total+item.value,0);
  return {tai,details,eligible:tai>=8};
}
function webMahjongNewGame(players) {
  const wall=webMahjongShuffle(WEB_MAHJONG_TILES.flatMap(tile=>[tile,tile,tile,tile]));
  const hands={},discards={},melds={},flowers={};
  for(const player of players) { hands[player.id]=wall.splice(0,16); discards[player.id]=[];melds[player.id]=[];flowers[player.id]=[]; }
  hands[players[0].id].push(wall.shift());
  return {players,wall,hands,discards,melds,flowers,turn:0,dealer:0,round:1,claim:null,message:'台式 16 張｜8 台起胡。莊家請先出牌。',winner:null};
}
function webMahjongChiOptions(hand,tile) {
  const index=WEB_MAHJONG_TILES.indexOf(tile);
  if(index<0||index>=27) return [];
  const start=Math.floor(index/9)*9,options=[];
  for(const offset of [-2,-1,0]) {
    const first=index+offset;
    if(first<start||first+2>=start+9) continue;
    const needed=[first,first+1,first+2].filter(value=>value!==index).map(value=>WEB_MAHJONG_TILES[value]);
    const copy=[...hand];
    if(needed.every(value=>{const at=copy.indexOf(value);if(at<0)return false;copy.splice(at,1);return true;})) options.push(needed);
  }
  return options;
}
function webMahjongTingOptions(hand,melds=[]) {
  const options=[];
  for(const discard of [...new Set(hand)]) {
    const copy=[...hand],at=copy.indexOf(discard);copy.splice(at,1);
    const waits=WEB_MAHJONG_TILES.filter(tile=>webMahjongWin([...copy,tile],melds));
    if(waits.length) options.push({discard,waits});
  }
  return options;
}
function webMahjongEnsureState(game) {
  game.hands??={};game.discards??={};game.melds??={};game.flowers??={};game.players??=[];
  for(const player of game.players) {
    game.hands[player.id]??=[];
    game.discards[player.id]??=[];
    game.melds[player.id]??=[];
    game.flowers[player.id]??=[];
  }
  return game;
}
function webMahjongOpenClaims(game,discarderId,tile) {
  const discarderIndex=game.players.findIndex(player=>player.id===discarderId),options={};
  for(let index=0;index<game.players.length;index++) {
    const player=game.players[index];
    if(player.id===discarderId||player.bot) continue;
    const hand=game.hands[player.id]||[],actions=[];
    const score=webMahjongTai(game,player.id,'discard',tile);
    if(webMahjongWin([...hand,tile],game.melds?.[player.id]||[])&&score.eligible) actions.push('hu');
    if(hand.filter(value=>value===tile).length>=2) actions.push('pong');
    if(index===(discarderIndex+1)%game.players.length&&webMahjongChiOptions(hand,tile).length) actions.push('chi');
    if(actions.length) options[player.id]=actions;
  }
  const ids=Object.keys(options);
  return ids.length?{discarderId,tile,options}:null;
}
function webMahjongDrawNext(game) {
  if(!game.wall.length) { game.ended=true;game.message='牌牆已摸完，本局流局。';return false; }
  game.turn=(game.turn+1)%game.players.length;
  const next=game.players[game.turn];
  game.hands[next.id].push(game.wall.shift());
  return true;
}
function webMahjongAfterDiscard(game,player,tile) {
  const claim=webMahjongOpenClaims(game,player.id,tile);
  if(claim) {
    game.claim=claim;
    game.message=`${player.name} 打出 ${tile}，等待玩家選擇吃、碰或胡。`;
    return;
  }
  if(webMahjongDrawNext(game)) {
    const next=game.players[game.turn];
    game.message=`${player.name} 打出 ${tile}，輪到 ${next.name}。`;
    webMahjongBotTurns(game);
  }
}
function webMahjongLoad(roomId) {
  const row=db.prepare('SELECT * FROM web_mahjong_rooms WHERE room_id=?').get(roomId);
  if(!row) throw new Error('找不到此麻將房間，可能已結束或房號輸入錯誤。');
  return {...row,state:JSON.parse(row.state_json||'{}')};
}
function webMahjongSave(room) {
  db.prepare('UPDATE web_mahjong_rooms SET status=?,state_json=?,updated_at=? WHERE room_id=?').run(room.status,JSON.stringify(room.state),Date.now(),room.room_id);
}
function webMahjongPlayers(roomId) {
  return db.prepare('SELECT player_id id,name,seat FROM web_mahjong_players WHERE room_id=? ORDER BY seat').all(roomId);
}
function webMahjongPublicState(room,playerId) {
  const game=webMahjongEnsureState(room.state),players=game.players.length?game.players:webMahjongPlayers(room.room_id);
  if(!players.some(player=>player.id===playerId)) throw new Error('你不在這個房間中。');
  const current=players[game.turn||0];
  const tai=webMahjongTai(game,playerId,'self'),claim=game.claim?.options?.[playerId]?{tile:game.claim.tile,fromId:game.claim.discarderId,actions:game.claim.options[playerId]}:null;
  const isTurn=!game.claim&&current?.id===playerId;
  return {roomId:room.room_id,status:room.status,ownerId:room.owner_id,players:players.map(player=>({id:player.id,name:player.name,seat:player.seat,isBot:player.bot||false,handCount:(game.hands?.[player.id]||[]).length,discards:game.discards?.[player.id]||[],melds:game.melds?.[player.id]||[],flowers:game.flowers?.[player.id]||[]})),turnPlayerId:game.claim?null:current?.id||null,wallCount:game.wall?.length||0,message:game.message||'',winner:game.winner||null,hand:game.hands?.[playerId]||[],selfHu:isTurn&&webMahjongWin(game.hands?.[playerId]||[],game.melds?.[playerId]||[]),tai,claim,claimPending:game.claim?{tile:game.claim.tile}:null,ting:isTurn?webMahjongTingOptions(game.hands?.[playerId]||[],game.melds?.[playerId]||[]):[]};
}
function webMahjongBotTurns(game) {
  let safety=24;
  while(safety-->0) {
    const player=game.players[game.turn];
    if(!player?.bot||!game.wall.length||game.winner) return;
    const hand=game.hands[player.id],counts=new Map();
    hand.forEach(tile=>counts.set(tile,(counts.get(tile)||0)+1));
    const index=hand.findIndex(tile=>counts.get(tile)===1);
    const tile=hand.splice(index<0?hand.length-1:index,1)[0];
    game.discards[player.id].push(tile);
    webMahjongAfterDiscard(game,player,tile);
    if(game.claim||game.ended) return;
  }
}
function webMahjongCreate(body) {
  const playerId=String(body.playerId||'').slice(0,80),name=String(body.name||'玩家').trim().slice(0,20)||'玩家',mode=body.mode==='solo'?'solo':'multi';
  if(!playerId) throw new Error('缺少玩家識別。請重新整理頁面後再試。');
  const roomId=randomUUID().replace(/-/g,'').slice(0,6).toUpperCase();
  db.prepare('INSERT INTO web_mahjong_rooms(room_id,owner_id,status,state_json,updated_at) VALUES(?,?,\'lobby\',\'{}\',?)').run(roomId,playerId,Date.now());
  db.prepare('INSERT INTO web_mahjong_players(room_id,player_id,name,seat) VALUES(?,?,?,0)').run(roomId,playerId,name);
  const room=webMahjongLoad(roomId);
  if(mode==='solo') {
    const players=[{id:playerId,name,seat:0},...webMahjongBots.map((bot,seat)=>({id:`bot:${roomId}:${seat}`,name:bot,seat:seat+1,bot:true}))];
    room.status='playing';room.state=webMahjongNewGame(players);webMahjongSave(room);
  }
  return webMahjongPublicState(webMahjongLoad(roomId),playerId);
}
function webMahjongJoin(body) {
  const roomId=String(body.roomId||'').trim().toUpperCase(),playerId=String(body.playerId||'').slice(0,80),name=String(body.name||'玩家').trim().slice(0,20)||'玩家';
  const room=webMahjongLoad(roomId);
  if(room.status!=='lobby') throw new Error('這個牌局已經開始，無法再加入。');
  const existing=db.prepare('SELECT 1 FROM web_mahjong_players WHERE room_id=? AND player_id=?').get(roomId,playerId);
  if(!existing) {
    const count=webMahjongPlayers(roomId).length;
    if(count>=4) throw new Error('房間已滿。');
    db.prepare('INSERT INTO web_mahjong_players(room_id,player_id,name,seat) VALUES(?,?,?,?)').run(roomId,playerId,name,count);
  }
  return webMahjongPublicState(webMahjongLoad(roomId),playerId);
}
function webMahjongAction(body) {
  const room=webMahjongLoad(String(body.roomId||'').toUpperCase()),playerId=String(body.playerId||'');
  webMahjongEnsureState(room.state);
  if(body.action==='start') {
    if(room.owner_id!==playerId) throw new Error('只有房主能開始牌局。');
    const humans=webMahjongPlayers(room.room_id);
    if(humans.length<2) throw new Error('多人房至少要兩位玩家才能開始。');
    const players=[...humans];
    while(players.length<4) { const seat=players.length;players.push({id:`bot:${room.room_id}:${seat}`,name:webMahjongBots[seat-1]||'電腦',seat,bot:true}); }
    room.status='playing';room.state=webMahjongNewGame(players);webMahjongSave(room);
  } else if(body.action==='discard') {
    if(room.status!=='playing') throw new Error('牌局尚未開始。');
    const game=room.state,current=game.players[game.turn];
    if(game.claim) throw new Error('請先處理吃、碰、胡的選擇。');
    if(!current||current.id!==playerId) throw new Error('現在還不是你的回合。');
    const index=Number(body.index),hand=game.hands[playerId];
    if(!Number.isInteger(index)||index<0||index>=hand.length) throw new Error('指定的手牌不存在。');
    const tile=hand.splice(index,1)[0];game.discards[playerId].push(tile);
    webMahjongAfterDiscard(game,current,tile);
    if(game.ended) room.status='finished';
    webMahjongSave(room);
  } else if(body.action==='claim') {
    if(room.status!=='playing') throw new Error('牌局尚未開始。');
    const game=room.state,claim=game.claim,action=String(body.claim||'');
    if(!claim||!claim.options?.[playerId]) throw new Error('目前沒有可由你處理的吃、碰、胡。');
    if(!claim.options[playerId].includes(action)&&action!=='pass') throw new Error('此牌無法執行該動作。');
    const player=game.players.find(value=>value.id===playerId),hand=game.hands[playerId];
    if(action==='pass') {
      delete claim.options[playerId];
      if(Object.keys(claim.options).length) game.message=`等待其他玩家對 ${claim.tile} 做出選擇。`;
      else {
        const discarder=game.players.find(value=>value.id===claim.discarderId);
        game.claim=null;
        if(webMahjongDrawNext(game)) { game.message=`所有玩家略過 ${claim.tile}，輪到 ${game.players[game.turn].name}。`;webMahjongBotTurns(game); }
        else room.status='finished';
      }
    } else if(action==='hu') {
      const score=webMahjongTai(game,playerId,'discard',claim.tile);
      game.winner={playerId,name:player.name,method:'放槍胡',tai:score.tai,details:score.details};
      game.message=`🎉 ${player.name} 胡 ${claim.tile}，${score.tai} 台（8 台起胡）。`;
      game.claim=null;room.status='finished';
    } else {
      const remove=value=>{const at=hand.indexOf(value);if(at<0)throw new Error('手牌資料已變更，請重新整理。');hand.splice(at,1);};
      let meld;
      if(action==='pong') { remove(claim.tile);remove(claim.tile);meld=[claim.tile,claim.tile,claim.tile]; }
      else { const needed=webMahjongChiOptions(hand,claim.tile)[0];if(!needed)throw new Error('目前無法用這張牌吃牌。');needed.forEach(remove);meld=[...needed,claim.tile]; }
      game.discards[claim.discarderId].pop();
      game.melds[playerId].push(meld);
      game.turn=game.players.findIndex(value=>value.id===playerId);
      game.claim=null;
      game.message=`${player.name} ${action==='pong'?'碰':'吃'} ${claim.tile}，請打出一張牌。`;
    }
    if(game.ended) room.status='finished';
    webMahjongSave(room);
  } else if(body.action==='hu') {
    if(room.status!=='playing') throw new Error('牌局尚未開始。');
    const game=room.state,current=game.players[game.turn];
    if(game.claim) throw new Error('請先處理其他玩家對棄牌的反應。');
    if(!current||current.id!==playerId) throw new Error('只有輪到自己摸牌時才能自摸。');
    if(!webMahjongWin(game.hands[playerId],game.melds[playerId])) throw new Error('你的手牌尚未構成合法胡牌牌型。');
    const score=webMahjongTai(game,playerId,'self');
    if(!score.eligible) throw new Error(`目前 ${score.tai} 台，未達 8 台起胡。`);
    game.winner={playerId,name:current.name,method:'自摸',tai:score.tai,details:score.details};
    game.message=`🎉 ${current.name} 自摸胡牌！${score.tai} 台（8 台起胡）。`;
    room.status='finished';webMahjongSave(room);
  } else throw new Error('不支援的麻將操作。');
  return webMahjongPublicState(webMahjongLoad(room.room_id),playerId);
}
async function activityRequestBody(request) {
  let raw='';
  for await (const chunk of request) {
    raw+=chunk;
    if(raw.length>32768) throw new Error('請求內容過大');
  }
  return raw?JSON.parse(raw):{};
}
async function activityLargeRequestBody(request,maxBytes=12*1024*1024) {
  const chunks=[];let total=0;
  for await (const chunk of request) {
    total+=chunk.length;
    if(total>maxBytes) throw new Error('上傳資料超過 12 MB 限制');
    chunks.push(chunk);
  }
  return total?JSON.parse(Buffer.concat(chunks,total).toString('utf8')):{};
}
if(ACTIVITY_BACKEND_SECRET&&ACTIVITY_SIGNING_SECRET) {
  createServer(async (request,response)=>{
    try {
      const url=new URL(request.url,'http://localhost');
      if(serveActivityStatic(request,response,url)) return;
      const directApi=url.pathname==='/api'||url.pathname.startsWith('/api/');
      if(directApi) url.pathname=`/activity${url.pathname.slice(4)}`;
      else {
        const supplied=String(request.headers['x-activity-backend-secret']||'');
        const expected=Buffer.from(ACTIVITY_BACKEND_SECRET),received=Buffer.from(supplied);
        if(expected.length!==received.length||!timingSafeEqual(expected,received)) return activityJson(response,401,{ok:false,error:'Unauthorized'});
      }
      if(request.method==='GET'&&url.pathname==='/activity/garage') {
        const session=parseVehicleActivityToken(url.searchParams.get('session'));
        return activityJson(response,200,{ok:true,...activityPayload(session)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/garage/confirm') {
        const body=await activityRequestBody(request),session=parseVehicleActivityToken(body.session);
        if(body.assetId!==session.assetId) throw new Error('車輛資料不一致，請重新開啟改裝連結');
        const result=purchaseVehicleModBundle(session.guildId,session.userId,session.assetId,body.selections||{});
        return activityJson(response,200,{ok:true,message:`已完成 ${result.asset.name} 改裝`,price:result.price,balance:result.balance,current:result.selections,changes:result.changes});
      }
      if(request.method==='GET'&&url.pathname==='/activity/appearance') {
        const session=parseAppearanceActivityToken(url.searchParams.get('session'));
        return activityJson(response,200,{ok:true,...await appearancePayload(session)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/appearance/select') {
        const body=await activityRequestBody(request),session=parseAppearanceActivityToken(body.session);
        const result=equipCharacterStyle(session.guildId,session.userId,String(body.characterId||''),String(body.styleId||''));
        return activityJson(response,200,{ok:true,message:`已套用「${result.character.name}｜${result.style.name}」`,...await appearancePayload(session)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/appearance/purchase') {
        const body=await activityRequestBody(request),session=parseAppearanceActivityToken(body.session);
        const result=purchaseCharacterCosmetic(session.guildId,session.userId,String(body.characterId||''));
        return activityJson(response,200,{ok:true,message:`已購入並套用「${result.character.name}｜${result.style.name}」，支付 ${fmt(result.character.price)}。`,...await appearancePayload(session)});
      }
      if(request.method==='POST'&&['/activity/appearance/save','/activity/appearance/preset','/activity/appearance/publish'].includes(url.pathname)) {
        const body=await activityRequestBody(request);parseAppearanceActivityToken(body.session);
        throw new Error('舊版分層換裝系統已取消，請回到角色造型頁選擇完整造型');
      }
      if(request.method==='GET'&&url.pathname==='/activity/appearance-admin') {
        const session=await parseAppearanceAdminActivityToken(url.searchParams.get('session'));
        return activityJson(response,200,{ok:true,...await appearanceAdminPayload(session)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/appearance-admin/upload') {
        const body=await activityLargeRequestBody(request),session=await parseAppearanceAdminActivityToken(body.session);
        const style=uploadCharacterStyle(session.guildId,session.userId,body);
        return activityJson(response,200,{ok:true,message:`已為角色上傳「${style.name}」`,style,...await appearanceAdminPayload(session)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/appearance-admin/active') {
        const body=await activityRequestBody(request),session=await parseAppearanceAdminActivityToken(body.session);
        setCharacterStyleActive(session.guildId,String(body.styleId||''),Boolean(body.active));
        return activityJson(response,200,{ok:true,message:body.active?'造型已開放給玩家':'造型已暫停顯示',...await appearanceAdminPayload(session)});
      }
      if(request.method==='GET'&&url.pathname==='/activity/game') {
        const session=parseGameActivityToken(url.searchParams.get('session'));
        return activityJson(response,200,{ok:true,...await webGamePayload(session)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/game/stamina-restore') {
        const body=await activityRequestBody(request),session=parseGameActivityToken(body.session);
        const result=claimDailyStaminaRestore(session.guildId,session.userId);
        return activityJson(response,200,{ok:true,message:`已免費恢復 ${result.restored} 點體力`,result,...await webGamePayload(session)});
      }
      if(request.method==='GET'&&url.pathname==='/activity/real-estate') {
        const session=parseGameActivityToken(url.searchParams.get('session'));
        return activityJson(response,200,{ok:true,...await webRealEstatePayload(session)});
      }
      if(request.method==='POST'&&url.pathname.startsWith('/activity/real-estate/')) {
        const body=await activityRequestBody(request),session=parseGameActivityToken(body.session),g=session.guildId,u=session.userId;
        const action=url.pathname.slice('/activity/real-estate/'.length);
        let message='城市資料已更新';
        if(action==='city-build') { const result=buildWebCityTiles(g,u,String(body.tool||''),body.cells);message=`已完成 ${result.tool.name} ×${result.cells}，支付 ${fmt(result.totalCost)} 金幣`; }
        else if(action==='city-claim') { const result=claimWebCityTax(g,u);message=`已領取 ${fmt(result.amount)} 金幣城市稅收`; }
        else if(action==='unlock') { const result=unlockWebRealEstatePlot(g,u,body.plotNo);message=`已購買「${result.name}」`; }
        else if(action==='build') { const result=buildWebRealEstate(g,u,body.plotNo,body.buildingId);message=`${result.building.name} 已開始施工`; }
        else if(action==='operate') { const result=startWebRealEstateOperation(g,u,body.plotNo);message=`${result.building.name} 已開始營運，本期事件：${result.event.name}`; }
        else if(action==='claim') { const result=claimWebRealEstateRevenue(g,u,body.plotNo);message=`已領取 ${fmt(result.revenue)} 金幣營收`; }
        else if(action==='upgrade') { const result=upgradeWebRealEstate(g,u,body.plotNo);message=`${result.building.name} 已完成升級`; }
        else if(action==='repair') { const result=repairWebRealEstate(g,u,body.plotNo);message=`${result.building.name} 已恢復至 100 狀況`; }
        else throw new Error('不支援的城市建設操作');
        return activityJson(response,200,{ok:true,message,...await webRealEstatePayload(session)});
      }
      if(request.method==='GET'&&url.pathname==='/activity/game/vehicle-pvp') {
        const session=parseGameActivityToken(url.searchParams.get('session'));
        return activityJson(response,200,{ok:true,...await webVehiclePvpPayload(session)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/game/vehicle-pvp/create') {
        const body=await activityRequestBody(request),session=parseGameActivityToken(body.session);
        return activityJson(response,200,{ok:true,message:'PVP 房間已建立，把房碼交給同伺服器的對手',...await webVehiclePvpCreate(session,body)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/game/vehicle-pvp/join') {
        const body=await activityRequestBody(request),session=parseGameActivityToken(body.session);
        return activityJson(response,200,{ok:true,message:'已加入房間，雙方下注與體力已鎖定',...await webVehiclePvpJoin(session,body)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/game/vehicle-pvp/cancel') {
        const body=await activityRequestBody(request),session=parseGameActivityToken(body.session);
        return activityJson(response,200,{ok:true,message:'房間已取消，未扣除任何金幣或體力',...await webVehiclePvpCancel(session,body)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/mahjong/create') {
        return activityJson(response,200,{ok:true,game:webMahjongCreate(await activityRequestBody(request))});
      }
      if(request.method==='POST'&&url.pathname==='/activity/mahjong/join') {
        return activityJson(response,200,{ok:true,game:webMahjongJoin(await activityRequestBody(request))});
      }
      if(request.method==='POST'&&url.pathname==='/activity/mahjong/action') {
        return activityJson(response,200,{ok:true,game:webMahjongAction(await activityRequestBody(request))});
      }
      if(request.method==='GET'&&url.pathname==='/activity/mahjong/state') {
        const room=webMahjongLoad(url.searchParams.get('roomId')||'');
        return activityJson(response,200,{ok:true,game:webMahjongPublicState(room,url.searchParams.get('playerId')||'')});
      }
      if(request.method==='GET'&&url.pathname==='/activity/scratch') {
        return activityJson(response,200,{ok:true,ticket:webScratchState(url.searchParams.get('session')||'')});
      }
      if(request.method==='POST'&&url.pathname==='/activity/scratch/settle') {
        const body=await activityRequestBody(request);
        return activityJson(response,200,{ok:true,ticket:webScratchSettle(body.session||'',body.scratchedPercent)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/scratch/chase') {
        const body=await activityRequestBody(request);
        return activityJson(response,200,{ok:true,ticket:webScratchChase(body.session||'')});
      }
      if(request.method==='GET'&&url.pathname==='/activity/jenga') {
        return activityJson(response,200,{ok:true,game:webJengaState(url.searchParams.get('session')||'')});
      }
      if(request.method==='POST'&&url.pathname==='/activity/jenga/pull') {
        const body=await activityRequestBody(request);
        return activityJson(response,200,{ok:true,game:webJengaPull(body.session||'',body.blockIndex,body.pulls)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/jenga/cash') {
        const body=await activityRequestBody(request);
        return activityJson(response,200,{ok:true,game:webJengaCash(body.session||'',body.pulls)});
      }
      if(request.method==='POST'&&url.pathname==='/activity/jenga/chase') {
        const body=await activityRequestBody(request);
        return activityJson(response,200,{ok:true,game:webJengaChase(body.session||'')});
      }
      if(request.method==='GET'&&url.pathname==='/activity/claw') {
        return activityJson(response,200,{ok:true,game:webClawState(url.searchParams.get('session')||'')});
      }
      if(request.method==='POST'&&url.pathname==='/activity/claw/drop') {
        const body=await activityRequestBody(request);
        return activityJson(response,200,{ok:true,game:webClawDrop(body.session||'',body.clawX)});
      }
      if(request.method==='GET'&&url.pathname==='/activity/health') return activityJson(response,200,{ok:true});
      return activityJson(response,404,{ok:false,error:'Not found'});
    } catch(error) {
      console.error('Activity API error:',error);
      return activityJson(response,400,{ok:false,error:error.message||'改裝失敗'});
    }
  }).listen(ACTIVITY_API_PORT,'0.0.0.0',()=>console.log(`Activity API listening on ${ACTIVITY_API_PORT}`));
} else {
  console.warn('Activity API disabled: missing ACTIVITY_BACKEND_SECRET or ACTIVITY_SIGNING_SECRET');
}
client.login(TOKEN);
