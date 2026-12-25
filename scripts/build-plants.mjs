#!/usr/bin/env node
/**
 * 植物数据库构建脚本
 *
 * 读取 .consult/plant-variety-database/data 下的 CSV，生成：
 *   - src/lib/data/species-index.json   全量物种索引（客户端图鉴用）
 *   - src/lib/data/species-detail.json  物种完整档案（服务端详情页用）
 *
 * 所有中文名称、花色解析、视觉原型、稀有度均在此处一次性计算，运行时不再解析 CSV。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSV_DIR = process.env.PLANT_CSV_DIR
	? path.resolve(process.env.PLANT_CSV_DIR)
	: path.join(ROOT, '.consult/plant-variety-database/data');
const OUT_DIR = path.join(ROOT, 'src/lib/data');

/* ------------------------------------------------------------------ */
/* CSV 解析器（支持引号、转义引号、字段内换行）                         */
/* ------------------------------------------------------------------ */
function parseCSV(text) {
	const rows = [];
	let row = [];
	let cur = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"') {
				if (text[i + 1] === '"') {
					cur += '"';
					i++;
				} else {
					quoted = false;
				}
			} else {
				cur += c;
			}
		} else if (c === '"') {
			quoted = true;
		} else if (c === ',') {
			row.push(cur);
			cur = '';
		} else if (c === '\n') {
			row.push(cur);
			rows.push(row);
			row = [];
			cur = '';
		} else if (c !== '\r') {
			cur += c;
		}
	}
	if (cur.length || row.length) {
		row.push(cur);
		rows.push(row);
	}
	const [header, ...body] = rows;
	return body
		.filter((r) => r.length > 1)
		.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const readCSV = (name) => parseCSV(fs.readFileSync(path.join(CSV_DIR, name), 'utf8'));

/* ------------------------------------------------------------------ */
/* 中文名称词表                                                        */
/* ------------------------------------------------------------------ */
const CATEGORY_ZH = {
	allium: '葱蒜类',
	bean: '豆类',
	berry: '浆果',
	brassica: '十字花科',
	corn: '玉米',
	cucumber: '黄瓜',
	eggplant: '茄子',
	flower: '观赏花卉',
	'fruit-tree': '果树',
	grass: '观赏草',
	'ground-cover': '地被植物',
	herb: '香草',
	houseplant: '观叶植物',
	lettuce: '生菜',
	melon: '甜瓜',
	microgreen: '芽苗菜',
	'native-wildflower': '本土野花',
	'nut-tree': '坚果树',
	'ornamental-tree': '观花树',
	pea: '豌豆',
	pepper: '辣椒',
	'root-vegetable': '根茎蔬菜',
	rose: '月季',
	'shade-tree': '遮荫树',
	shrub: '灌木',
	squash: '南瓜西葫芦',
	succulent: '多肉植物',
	tomato: '番茄',
	tropical: '热带植物',
	vine: '藤本植物'
};

// 属名 -> 中文常用名（共 346 属）
const GENUS_ZH = {
	Abelmoschus: '秋葵', Acer: '枫树', Achillea: '蓍草', Adenium: '沙漠玫瑰', Aeonium: '莲花掌', Agastache: '藿香',
	Agave: '龙舌兰', Ageratum: '藿香蓟', Agrostemma: '麦仙翁', Ajuga: '筋骨草', Alcea: '蜀葵',
	Allium: '葱蒜', Alocasia: '海芋', Aloe: '芦荟', Aloysia: '柠檬马鞭草', Amaranthus: '苋菜',
	Amelanchier: '唐棣', Ammi: '大阿米芹', Ammobium: '银苞菊', Amorpha: '紫穗槐', Ananas: '菠萝',
	Anemone: '银莲花', Anethum: '莳萝', Angelica: '当归', Annona: '番荔枝', Anthriscus: '雪维菜',
	Anthurium: '红掌', Antirrhinum: '金鱼草', Apium: '芹菜', Aquilegia: '耧斗菜', Arctium: '牛蒡',
	Aronia: '野樱莓', Artemisia: '艾草', Artocarpus: '波罗蜜', Asarum: '细辛', Asclepias: '马利筋',
	Athyrium: '蹄盖蕨', Atriplex: '滨藜', Axonopus: '地毯草', Baptisia: '野靛', Barbarea: '山芥',
	Basella: '落葵', Beaucarnea: '酒瓶兰', Berberis: '小檗', Beta: '甜菜', Betula: '桦树',
	Borago: '琉璃苣', Bougainvillea: '三角梅', Brassica: '甘蓝', Briza: '凌风草', Bupleurum: '柴胡',
	Buxus: '黄杨', Calendula: '金盏花', Callirhoe: '罂粟葵', Callistephus: '翠菊', Camellia: '山茶',
	Capsicum: '辣椒', Carex: '薹草', Carica: '番木瓜', Carpinus: '鹅耳枥', Carthamus: '红花',
	Carum: '葛缕子', Carya: '山核桃', Castanea: '栗树', Catalpa: '梓树', Catharanthus: '长春花',
	Celosia: '鸡冠花', Celtis: '朴树', Cenchrus: '狼尾草', Centaurea: '矢车菊', Cercis: '紫荆',
	Cerinthe: '蜜蜡花', Ceropegia: '爱之蔓', Chamaecrista: '决明', Chamaedorea: '竹棕',
	Chamaemelum: '罗马洋甘菊', Chasmanthium: '海燕麦', Chelone: '龟头花', Chionanthus: '流苏树',
	Chlorophytum: '吊兰', Cichorium: '菊苣', Citrullus: '西瓜', Clarkia: '克拉花', Claytonia: '春美草',
	Clematis: '铁线莲', Cocos: '椰子', Consolida: '飞燕草', Coreopsis: '金鸡菊', Coriandrum: '香菜',
	Cornus: '四照花', Cortaderia: '蒲苇', Corylus: '榛子', Cosmos: '波斯菊', Cotinus: '黄栌',
	Craspedia: '金槌花', Crassula: '青锁龙', Crataegus: '山楂', Cucumis: '黄瓜', Cucurbita: '南瓜',
	Cuminum: '孜然', Cymbopogon: '香茅', Cynara: '洋蓟', Cynodon: '狗牙根', Cynoglossum: '倒提壶',
	Dahlia: '大丽花', Daucus: '胡萝卜', Delphinium: '翠雀', Dianthus: '石竹', Dicentra: '荷包牡丹',
	Digitalis: '毛地黄', Diplotaxis: '芝麻菜', Dolichos: '扁豆', Dracaena: '龙血树', Echeveria: '石莲花',
	Echinacea: '松果菊', Echinops: '蓝刺头', Epimedium: '淫羊藿', Epipremnum: '绿萝', Eremochloa: '假俭草',
	Eruca: '芝麻菜', Eryngium: '刺芹', Erythronium: '猪牙花', Eschscholzia: '花菱草', Eucalyptus: '桉树',
	Euonymus: '卫矛', Euphorbia: '大戟', Eustoma: '洋桔梗', Eutrochium: '泽兰', Fagopyrum: '荞麦',
	Fagus: '山毛榉', Ferocactus: '强刺球', Festuca: '羊茅', Ficus: '榕树', Foeniculum: '茴香',
	Forsythia: '连翘', Fragaria: '草莓', Fraxinus: '白蜡树', Gaillardia: '天人菊', Galium: '拉拉藤',
	Geranium: '老鹳草', Ginkgo: '银杏', Glebionis: '茼蒿', Gleditsia: '皂荚', Glycine: '大豆',
	Goeppertia: '竹芋', Gomphrena: '千日红', Graptopetalum: '胧月', Gymnocladus: '肥皂荚',
	Gypsophila: '满天星', Hakonechloa: '风知草', Hamamelis: '金缕梅', Haworthia: '十二卷',
	Hedera: '常春藤', Helianthus: '向日葵', Helichrysum: '麦秆菊', Helictotrichon: '燕麦草',
	Heuchera: '矾根', Hibiscus: '木槿', Hippophae: '沙棘', Hosta: '玉簪', Hoya: '球兰',
	Hydrangea: '绣球', Hylotelephium: '八宝景天', Hyssopus: '神香草', Ilex: '冬青', Impatiens: '凤仙花',
	Ipomoea: '牵牛', Iris: '鸢尾', Juglans: '核桃', Juniperus: '刺柏', Kalanchoe: '长寿花',
	Kalmia: '山月桂', Kerria: '棣棠', Kolkwitzia: '猬实', Lactuca: '生菜', Lagenaria: '葫芦',
	Lagerstroemia: '紫薇', Lagurus: '兔尾草', Lamium: '野芝麻', Lathyrus: '香豌豆', Lavandula: '薰衣草',
	Lepidium: '独行菜', Levisticum: '欧当归', Liatris: '蛇鞭菊', Ligustrum: '女贞', Lilium: '百合',
	Limonium: '勿忘我', Liquidambar: '枫香', Liriodendron: '鹅掌楸', Liriope: '麦冬', Lithops: '生石花',
	Lobelia: '半边莲', Lobularia: '香雪球', Lolium: '黑麦草', Lonicera: '忍冬', Luffa: '丝瓜',
	Lupinus: '羽扇豆', Lycium: '枸杞', Lysimachia: '过路黄', Macadamia: '澳洲坚果', Magnolia: '玉兰',
	Malus: '苹果', Mangifera: '芒果', Matricaria: '洋甘菊', Matthiola: '紫罗兰', Medicago: '苜蓿',
	Melinis: '糖蜜草', Melissa: '香蜂草', Melothria: '拇指西瓜', Mentha: '薄荷', Mimulus: '猴面花',
	Miscanthus: '芒草', Mitchella: '蔓虎刺', Mixed: '混合花卉', Moluccella: '贝壳花', Monarda: '美国薄荷',
	Monstera: '龟背竹', Musa: '香蕉', Nasturtium: '旱金莲', Nepeta: '猫薄荷', Nephrolepis: '肾蕨',
	Nicotiana: '花烟草', Nigella: '黑种草', Nyssa: '蓝果树', Ocimum: '罗勒', Oenothera: '月见草',
	Ophiopogon: '沿阶草', Origanum: '牛至', Pachysandra: '富贵草', Paeonia: '芍药', Panicum: '柳枝稷',
	Papaver: '罂粟', Parthenocissus: '爬山虎', Paspalum: '雀稗', Pastinaca: '欧防风', Pelargonium: '天竺葵',
	Pennisetum: '狼尾草', Penstemon: '钓钟柳', Perilla: '紫苏', Persea: '牛油果', Petroselinum: '欧芹',
	Petunia: '矮牵牛', Phacelia: '粉蝶花', Phaseolus: '菜豆', Philadelphus: '山梅花', Philodendron: '喜林芋',
	Phleum: '猫尾草', Phlox: '福禄考', Physalis: '灯笼果', Physocarpus: '风箱果', Physostegia: '随意草',
	Picea: '云杉', Pieris: '马醉木', Pilea: '冷水花', Pistacia: '开心果', Pisum: '豌豆',
	Platanus: '悬铃木', Plectranthus: '到手香', Poa: '早熟禾', Podophyllum: '鬼臼', Polemonium: '花荵',
	Prunus: '樱桃', Psidium: '番石榴', Punica: '石榴', Pycnanthemum: '山薄荷', Pyrus: '梨',
	Quercus: '橡树', Raphanus: '萝卜', Ratibida: '草原松果菊', Ravenea: '国王椰子', Rhodanthe: '小麦秆菊',
	Rhododendron: '杜鹃', Rhus: '漆树', Rosa: '月季', Rosmarinus: '迷迭香', Rubus: '树莓',
	Rudbeckia: '黑心菊', Rumex: '酸模', Ruta: '芸香', Sagina: '漆姑草', Salix: '柳树',
	Salvia: '鼠尾草', Satureja: '香薄荷', Scabiosa: '蓝盆花', Schizachyrium: '须芒草', Schlumbergera: '蟹爪兰',
	Scindapsus: '星点藤', Sedum: '景天', Sempervivum: '长生草', Senecio: '千里光', Setaria: '狗尾草',
	Silphium: '松香草', Sisyrinchium: '庭菖蒲', Solanum: '茄', Solidago: '一枝黄花', Sorghum: '高粱',
	Spathiphyllum: '白掌', Spigelia: '赤根草', Spinacia: '菠菜', Spiraea: '绣线菊', Stachys: '水苏',
	Stenotaphrum: '钝叶草', Stevia: '甜叶菊', Stokesia: '斯托克斯菊', Strelitzia: '鹤望兰',
	Symphyotrichum: '紫菀', Syringa: '丁香', Tagetes: '万寿菊', Tanacetum: '菊蒿', Taraxacum: '蒲公英',
	Taxodium: '落羽杉', Taxus: '红豆杉', Thuja: '侧柏', Thymus: '百里香', Tiarella: '黄水枝',
	Tilia: '椴树', Tithonia: '墨西哥向日葵', Trachymene: '蓝蕾丝花', Tradescantia: '紫露草', Trifolium: '三叶草',
	Trigonella: '葫芦巴', Trillium: '延龄草', Triticosecale: '小黑麦', Triticum: '小麦', Tropaeolum: '旱金莲',
	Tulipa: '郁金香', Ulmus: '榆树', Vaccinium: '越橘', Valeriana: '缬草', Valerianella: '野苣',
	Verbena: '马鞭草', Vernonia: '斑鸠菊', Viburnum: '荚蒾', Vicia: '蚕豆', Vigna: '豇豆',
	Vinca: '蔓长春花', Viola: '堇菜', Weigela: '锦带花', Wisteria: '紫藤', Xeranthemum: '麦秆菊',
	Zamioculcas: '金钱树', Zea: '玉米', Zelkova: '榉树', Zingiber: '姜', Zinnia: '百日草',
	Zizia: '金芹', Zoysia: '结缕草'
};

// 按类别覆盖更贴切的中文属名
const CATEGORY_GENUS_OVERRIDE = {
	tomato: '番茄',
	eggplant: '茄子',
	lettuce: '生菜',
	melon: '甜瓜',
	pepper: '辣椒',
	basil: '罗勒',
	herb_basil: '罗勒',
	brassica: '甘蓝',
	allium: '葱蒜',
	corn: '玉米',
	cucumber: '黄瓜',
	squash: '南瓜',
	'root-vegetable': '根菜',
	berry: '浆果',
	'nut-tree': '坚果树',
	'fruit-tree': '果树',
	microgreen: '芽苗菜',
	pea: '豌豆',
	bean: '豆类'
};

/* ------------------------------------------------------------------ */
/* 颜色解析                                                            */
/* ------------------------------------------------------------------ */
// [匹配规则, 色相, 饱和度, 明度, 中文名]
const COLOR_TOKENS = [
	[/golden[- ]yellow/g, 45, 88, 57, '金黄'],
	[/yellow[- ]green/g, 78, 58, 56, '黄绿'],
	[/green[- ]yellow/g, 78, 62, 58, '绿黄'],
	[/red[- ]orange/g, 16, 82, 55, '橙红'],
	[/orange[- ]red/g, 18, 78, 54, '橙红'],
	[/purple[- ]pink/g, 310, 56, 58, '紫粉'],
	[/pink[- ]purple/g, 315, 58, 60, '粉紫'],
	[/blue[- ]purple/g, 255, 52, 54, '蓝紫'],
	[/purple[- ]blue/g, 258, 54, 54, '紫蓝'],
	[/purple[- ]violet/g, 280, 48, 48, '紫罗兰'],
	[/purple[- ]black/g, 278, 38, 23, '紫黑'],
	[/purple[- ]bronze/g, 305, 34, 34, '紫铜'],
	[/purple[- ]red/g, 320, 46, 44, '紫红'],
	[/red[- ]purple/g, 330, 50, 45, '红紫'],
	[/burgundy[- ]red/g, 345, 56, 34, '酒红'],
	[/red[- ]burgundy/g, 345, 58, 36, '红褐'],
	[/blue[- ]green/g, 170, 38, 46, '蓝绿'],
	[/green[- ]blue/g, 168, 40, 46, '绿蓝'],
	[/blue[- ]gray/g, 200, 26, 60, '蓝灰'],
	[/blue[- ]grey/g, 200, 26, 60, '蓝灰'],
	[/gray[- ]green/g, 145, 17, 56, '灰绿'],
	[/grey[- ]green/g, 145, 17, 56, '灰绿'],
	[/silver[- ]green/g, 165, 15, 68, '银绿'],
	[/silvery[- ]green/g, 165, 15, 68, '银绿'],
	[/orange[- ]bronze/g, 28, 64, 44, '橙铜'],
	[/red[- ]brown/g, 14, 48, 36, '红褐'],
	[/brownish[- ]red/g, 10, 46, 36, '褐红'],
	[/pinkish[- ]coral/g, 10, 70, 70, '粉珊瑚'],
	[/pink[- ]coral/g, 8, 72, 70, '粉珊瑚'],
	[/cherry[- ]red/g, 350, 78, 52, '樱桃红'],
	[/crimson[- ]red/g, 348, 76, 44, '绯红'],
	[/bright red/g, 3, 76, 54, '亮红'],
	[/deep red/g, 356, 68, 40, '深红'],
	[/dark red/g, 356, 64, 34, '深红'],
	[/pure white/g, 45, 20, 95, '纯白'],
	[/creamy white/g, 42, 38, 88, '奶白'],
	[/cream[- ]colored/g, 42, 40, 86, '奶白'],
	[/light green/g, 105, 42, 56, '浅绿'],
	[/dark green/g, 140, 42, 30, '深绿'],
	[/medium green/g, 132, 42, 40, '中绿'],
	[/pale green/g, 95, 36, 68, '浅绿'],
	[/deep green/g, 148, 44, 28, '深绿'],
	[/bright green/g, 120, 50, 50, '亮绿'],
	[/golden[- ]yellow/g, 45, 88, 57, '金黄'],
	[/golden/g, 44, 86, 54, '金黄'],
	[/burgundy/g, 345, 55, 34, '酒红'],
	[/crimson/g, 348, 74, 46, '绯红'],
	[/scarlet/g, 6, 78, 52, '猩红'],
	[/vermilion/g, 10, 82, 54, '朱红'],
	[/magenta/g, 315, 68, 52, '洋红'],
	[/fuchsia/g, 318, 72, 58, '紫红'],
	[/lavender/g, 270, 46, 74, '薰衣草紫'],
	[/lilac/g, 282, 42, 76, '丁香紫'],
	[/violet/g, 275, 48, 54, '紫罗兰'],
	[/purple/g, 278, 42, 46, '紫'],
	[/pink/g, 335, 68, 72, '粉'],
	[/rose/g, 340, 64, 62, '玫瑰红'],
	[/coral/g, 10, 76, 68, '珊瑚'],
	[/salmon/g, 8, 72, 70, '鲑粉'],
	[/peach/g, 22, 84, 76, '桃'],
	[/apricot/g, 30, 82, 74, '杏'],
	[/orange/g, 28, 86, 58, '橙'],
	[/golden/g, 44, 86, 54, '金黄'],
	[/yellow/g, 48, 88, 62, '黄'],
	[/chartreuse/g, 82, 64, 56, '黄绿'],
	[/lime/g, 88, 56, 54, '青柠'],
	[/emerald/g, 150, 55, 38, '翠绿'],
	[/sage/g, 140, 24, 60, '鼠尾草绿'],
	[/olive/g, 74, 38, 42, '橄榄绿'],
	[/teal/g, 176, 46, 40, '青绿'],
	[/turquoise/g, 178, 52, 52, '松石绿'],
	[/sky[- ]blue/g, 202, 72, 66, '天蓝'],
	[/sky/g, 202, 72, 66, '天蓝'],
	[/indigo/g, 236, 50, 44, '靛蓝'],
	[/blue/g, 216, 64, 54, '蓝'],
	[/red/g, 356, 72, 52, '红'],
	[/tan/g, 33, 36, 66, '浅棕'],
	[/beige/g, 36, 32, 76, '米色'],
	[/cream/g, 44, 42, 86, '奶白'],
	[/ivory/g, 45, 28, 92, '象牙白'],
	[/white/g, 42, 24, 94, '白'],
	[/black/g, 270, 14, 16, '黑'],
	[/grey/g, 220, 10, 58, '灰'],
	[/gray/g, 220, 10, 58, '灰'],
	[/silver/g, 200, 14, 76, '银'],
	[/bronze/g, 30, 52, 42, '古铜'],
	[/copper/g, 22, 58, 46, '铜'],
	[/rust/g, 16, 56, 40, '铁锈红'],
	[/brown/g, 27, 42, 36, '棕'],
	[/amber/g, 38, 84, 54, '琥珀'],
	[/emerald green/g, 150, 55, 38, '翠绿'],
	[/green/g, 132, 44, 40, '绿']
];

function darken(hsl, amount) {
	return [hsl[0], hsl[1], Math.max(8, Math.min(96, hsl[2] + amount))];
}

function scanColors(text) {
	const src = String(text || '').toLowerCase();
	const matches = [];
	for (const [re, h, s, l, zh] of COLOR_TOKENS) {
		re.lastIndex = 0;
		let m;
		while ((m = re.exec(src))) {
			const start = m.index;
			const end = start + m[0].length;
			// 跳过被更长匹配覆盖的区间
			if (matches.some((x) => start < x.end && end > x.start)) continue;
			const prefix = src.slice(Math.max(0, start - 18), start);
			let hh = h;
			let ss = s;
			let ll = l;
			let modZh = '';
			if (/(deep|dark|velvety|dusky)\s*$/.test(prefix)) {
				ll -= 13;
				modZh = '深';
			} else if (/(pale|light|soft|pastel)\s*$/.test(prefix)) {
				ll += 10;
				modZh = '浅';
			} else if (/(bright|brilliant|vivid|rich)\s*$/.test(prefix)) {
				ss = Math.min(96, ss + 6);
				ll += 3;
				modZh = '亮';
			} else if (/pure\s*$/.test(prefix)) {
				ss = Math.max(6, ss - 14);
			}
			matches.push({
				start,
				end,
				hsl: [hh, Math.max(6, Math.min(96, ss)), Math.max(10, Math.min(95, ll))],
				zh: modZh + zh,
				word: m[0]
			});
		}
	}
	return matches.sort((a, b) => a.start - b.start);
}

const ROLE_CATEGORIES = {
	fruit: new Set([
		'tomato', 'pepper', 'eggplant', 'cucumber', 'squash', 'melon', 'bean', 'pea', 'corn',
		'berry', 'fruit-tree', 'nut-tree', 'root-vegetable'
	]),
	leaf: new Set([
		'houseplant', 'grass', 'shade-tree', 'lettuce', 'brassica', 'microgreen',
		'root-vegetable', 'herb', 'succulent'
	])
};

function determineRole(category, text) {
	const t = String(text || '').toLowerCase();
	const hasFlower = /flower|bloom|petal|bract|spike|blossom|spathe/.test(t);
	const hasFoliage = /foliage|leaf|leaves|variegat/.test(t);
	if (ROLE_CATEGORIES.fruit.has(category)) return 'fruit';
	if (ROLE_CATEGORIES.leaf.has(category)) {
		if (category === 'herb' && hasFlower) return 'flower';
		if (category === 'grass' && hasFlower) return 'flower';
		return 'leaf';
	}
	if (category === 'shrub' || category === 'ornamental-tree' || category === 'tropical' || category === 'ground-cover') {
		if (hasFlower && !hasFoliage) return 'flower';
		return hasFlower ? 'flower' : 'leaf';
	}
	if (category === 'allium') {
		return /flower|globe|star/.test(t) ? 'flower' : 'leaf';
	}
	return 'flower';
}

const DEFAULT_PALETTE = {
	flower: [340, 68, 64],
	leaf: [136, 42, 38]
};

const FRUIT_DEFAULTS = {
	tomato: [4, 72, 52],
	pepper: [8, 74, 50],
	eggplant: [280, 36, 28],
	cucumber: [132, 40, 36],
	squash: [34, 78, 56],
	melon: [135, 40, 36],
	bean: [125, 42, 38],
	pea: [118, 44, 44],
	corn: [46, 82, 58],
	berry: [350, 64, 48],
	'tropical': [40, 76, 54],
	'fruit-tree': [4, 68, 50],
	'nut-tree': [28, 44, 42]
};

function parseColorInfo(rawColor, category) {
	const text = String(rawColor || '');
	const role = determineRole(category, text);
	const matches = scanColors(text);
	const lower = text.toLowerCase();

	let primary = null;
	let secondary = null;

	const nonGreen = matches.filter((m) => !(m.hsl[0] >= 95 && m.hsl[0] <= 175));
	const nonGreenNonBlueGray = nonGreen;
	const isGreenishFruit = ['cucumber', 'squash', 'melon', 'bean', 'pea', 'corn'].includes(category);

	if (role === 'flower') {
		const beforeCenter = matches.filter((m) => {
			const tail = lower.slice(m.end, m.end + 16);
			return !/^\s*(center|centers|throat|eye|cone)/.test(tail);
		});
		const pool = beforeCenter.length ? beforeCenter : matches;
		const pick = pool.filter((m) => !(m.hsl[0] >= 95 && m.hsl[0] <= 175));
		const chromatic = pick.filter((m) => !/^[银灰]/.test(m.zh) || m.zh.includes('白'));
		const finalPick = chromatic.length ? chromatic : pick;
		primary = (finalPick[0] || pick[0] || pool[0] || null);
		secondary =
			finalPick.find((m) => m !== primary) ||
			pick.find((m) => m !== primary) ||
			matches.find((m) => m !== primary && !(m.hsl[0] >= 95 && m.hsl[0] <= 175)) ||
			matches.find((m) => m !== primary) ||
			null;
	} else if (role === 'fruit') {
		const maturation = lower.search(/ripening|maturing|turning|when ripe|fully ripe|mature/);
		if (maturation >= 0) {
			const after = matches.filter((m) => m.end > maturation);
			primary = after[0] || matches[matches.length - 1] || matches[0] || null;
			secondary = matches.find((m) => m !== primary) || null;
		} else if (isGreenishFruit) {
			primary = matches[0] || null;
			secondary = matches[1] || null;
		} else {
			primary = nonGreen[0] || matches[0] || null;
			secondary = matches.find((m) => m !== primary) || null;
		}
	} else {
		// 叶色：优先取非“花/花瓣/果”的部分
		const flowerIdx = lower.search(/flower|bloom|blossom|petal/);
		const pool = flowerIdx > 0 ? matches.filter((m) => m.start < flowerIdx) : matches;
		primary = pool[0] || matches[0] || null;
		secondary = pool[1] || matches.find((m) => m !== primary) || null;
	}

	// 若角色为花但只命中绿色（如“Green foliage with white flowers”），尝试取白色
	if (role === 'flower' && primary && primary.hsl[0] >= 95 && primary.hsl[0] <= 175) {
		const alt = matches.find((m) => m !== primary && !(m.hsl[0] >= 95 && m.hsl[0] <= 175));
		if (alt) {
			secondary = primary;
			primary = alt;
		}
	}

	let leaf = [...DEFAULT_PALETTE.leaf];
	let leafDark = darken(leaf, -12);
	let flower = [...DEFAULT_PALETTE.flower];
	let accent = [44, 85, 60];

	if (role === 'flower') {
		flower = primary ? [...primary.hsl] : [...DEFAULT_PALETTE.flower];
		accent = secondary ? [...secondary.hsl] : rotateHue(flower, 42, 78, 58);
	} else if (role === 'fruit') {
		accent = primary ? [...primary.hsl] : [...(FRUIT_DEFAULTS[category] || FRUIT_DEFAULTS.tomato)];
		// 果色描述里的“红色果肉/深绿果皮”不应被当成花色；只有花色词附近的颜色才作为花色
		const flowerIdx = lower.search(/flower|bloom|blossom|petal/);
		const flowerNear =
			flowerIdx >= 0
				? matches.find(
						(m) =>
							m !== primary &&
							!(m.hsl[0] >= 95 && m.hsl[0] <= 175) &&
							Math.abs((m.start + m.end) / 2 - flowerIdx) < 70
					)
				: null;
		flower = flowerNear ? [...flowerNear.hsl] : defaultFlowerFor(category, accent);
		if (secondary && secondary.hsl[0] >= 95 && secondary.hsl[0] <= 175) {
			leaf = [...secondary.hsl];
			leafDark = darken(leaf, -12);
		}
	} else {
		leaf = primary ? [...primary.hsl] : [...DEFAULT_PALETTE.leaf];
		leafDark = darken(leaf, -13);
		// 叶色角色同样只采用“花/花序/花瓣”附近提到的颜色，避免把叶色/鳞茎色/果肉色当花色
		const flowerIdx = lower.search(/flower|bloom|blossom|petal/);
		const flowerNear =
			flowerIdx >= 0
				? matches.find(
						(m) =>
							m !== primary &&
							!(m.hsl[0] >= 95 && m.hsl[0] <= 175) &&
							Math.abs((m.start + m.end) / 2 - flowerIdx) < 70
					)
				: null;
		flower = flowerNear ? [...flowerNear.hsl] : defaultFlowerFor(category, leaf);
		accent = flowerNear ? [...flowerNear.hsl] : rotateHue(flower, 180, 55, 60);
	}

	// 记录花色/果色/叶色标签
	const baseZh = primary ? primary.zh : (role === 'flower' ? '粉' : role === 'fruit' ? '橙黄' : '绿');
	let patternZh = '';
	if (/striped|stripes|striping/.test(lower)) patternZh = ' · 条纹';
	else if (/speckled|spotted|mottled|dotted/.test(lower)) patternZh = ' · 斑点';
	else if (/variegated|variegation|variegated/.test(lower)) patternZh = ' · 锦化';
	else if (/bicolor|two-tone|mix of|mixed colors|multicolored|various|assorted/.test(lower)) patternZh = ' · 复色';
	else if (/edges|edge|rimmed|margins/.test(lower)) patternZh = ' · 镶边';
	else if (/gradient|shaded|blend/.test(lower)) patternZh = ' · 渐变';
	const roleZh = role === 'flower' ? '花色' : role === 'fruit' ? (category === 'root-vegetable' ? '根色' : '果色') : '叶色';
	const colorLabel = `${roleZh}：${baseZh}${patternZh}`;

	return {
		role,
		flower: roundHsl(flower),
		accent: roundHsl(accent),
		leaf: roundHsl(leaf),
		leafDark: roundHsl(leafDark),
		colorLabel
	};
}

function defaultFlowerFor(category, accent) {
	if (category === 'tomato') return [48, 82, 64];
	if (category === 'eggplant') return [275, 46, 62];
	if (category === 'pepper') return [48, 38, 90];
	if (category === 'pea' || category === 'bean') return [330, 58, 76];
	if (category === 'cucumber' || category === 'melon' || category === 'squash') return [48, 88, 64];
	if (category === 'herb') return [275, 46, 68];
	if (category === 'succulent') return [18, 74, 68];
	if (category === 'houseplant') return [50, 45, 82];
	if (category === 'grass') return [42, 58, 68];
	if (category === 'shade-tree') return [95, 35, 62];
	if (category === 'nut-tree') return [90, 30, 62];
	if (category === 'fruit-tree') return [338, 52, 78];
	if (category === 'berry') return [0, 20, 94];
	if (category === 'lettuce' || category === 'brassica' || category === 'root-vegetable' || category === 'microgreen') {
		return [50, 78, 64];
	}
	if (category === 'allium') return [280, 42, 64];
	if (category === 'corn') return [48, 70, 68];
	return rotateHue(accent, 150, 55, 65);
}

function rotateHue(hsl, shift, sat, light) {
	return [(hsl[0] + shift + 360) % 360, sat ?? hsl[1], light ?? hsl[2]];
}

function roundHsl(hsl) {
	return [Math.round(hsl[0]), Math.round(hsl[1]), Math.round(hsl[2])];
}

/* ------------------------------------------------------------------ */
/* 结构化字段解析                                                      */
/* ------------------------------------------------------------------ */
function firstNumber(value) {
	const m = String(value || '').match(/\d+(?:\.\d+)?/);
	return m ? Number(m[0]) : null;
}

const DEFAULT_TOTAL_DAYS = {
	microgreen: 12, lettuce: 50, 'root-vegetable': 55, herb: 65, flower: 72, rose: 80,
	tomato: 70, pepper: 75, bean: 58, pea: 58, squash: 60, corn: 80, berry: 95,
	houseplant: 85, succulent: 92, 'fruit-tree': 112, 'nut-tree': 120, 'shade-tree': 120,
	'ornamental-tree': 105, shrub: 90, vine: 85, 'native-wildflower': 72, 'ground-cover': 62,
	allium: 88, brassica: 66, cucumber: 58, eggplant: 74, melon: 80, tropical: 108, grass: 48
};
const DEFAULT_GERM_DAYS = {
	microgreen: 3, lettuce: 5, brassica: 6, tomato: 7, herb: 8, flower: 8, rose: 14,
	succulent: 18, houseplant: 20, 'fruit-tree': 16, 'nut-tree': 18, 'shade-tree': 18,
	'ornamental-tree': 16, shrub: 14, grass: 10, 'ground-cover': 10, allium: 9, corn: 7,
	bean: 6, pea: 6, cucumber: 6, melon: 6, squash: 6, pepper: 9, eggplant: 8,
	'root-vegetable': 8, berry: 18, tropical: 18, vine: 14, 'native-wildflower': 10
};

function parseTotalDays(v) {
	const raw = firstNumber(v.days_to_harvest);
	const def = DEFAULT_TOTAL_DAYS[v.category] || 70;
	let d = raw ?? def;
	// 多年生木本/浆果的“成熟天数”按花园节奏压缩
	if (d > 120) d = 120;
	if (d < 10) d = 10;
	return Math.round(d);
}

function parseSun(text) {
	const t = String(text || '').toLowerCase();
	if (t.includes('indoor') || t.includes('grow light') || t.includes('indirect')) return 'indoor';
	if (t.includes('full shade')) return 'shade';
	if (t.includes('partial') || t.includes('part sun') || t.includes('part shade') || t.includes('dappled')) return 'partial';
	return 'full';
}
const SUN_ZH = { full: '全日照', partial: '半阴 / 散射光', shade: '耐阴', indoor: '室内明亮光' };

function parseWater(text) {
	const t = String(text || '').toLowerCase();
	if (/^low|low water|drought tolerant|very drought|dry summer/.test(t)) return 'low';
	if (/mist|high|consistently moist|keep consistently moist|2-3 inches|1-2 inches|moist but not waterlogged/.test(t)) return 'high';
	return 'medium';
}
const WATER_ZH = { low: '少水 · 耐旱', medium: '适中', high: '喜湿润' };

function parseDifficulty(text) {
	const t = String(text || '').toLowerCase();
	if (/difficult|challenging|advanced/.test(t)) return 'hard';
	if (/^easy|very easy|easy to moderate|easy once established/.test(t)) return 'easy';
	return 'medium';
}
const DIFFICULTY_ZH = { easy: '新手友好', medium: '中等', hard: '进阶挑战' };

function deriveClimate(v) {
	const cat = v.category;
	const t = `${v.growing_season} ${v.sun_requirement}`.toLowerCase();
	if (cat === 'houseplant') return 'indoor';
	if (cat === 'tropical') return 'warm';
	if (['shade-tree', 'ornamental-tree', 'fruit-tree', 'nut-tree', 'shrub', 'vine', 'grass', 'ground-cover', 'rose'].includes(cat)) {
		return 'temperate';
	}
	if (t.includes('cool')) return 'cool';
	if (['lettuce', 'brassica', 'microgreen', 'root-vegetable'].includes(cat)) return 'cool';
	if (t.includes('warm')) return 'warm';
	if (t.includes('year round') || t.includes('year-round') || t.includes('perennial')) return 'temperate';
	if (cat === 'succulent') return 'warm';
	if (cat === 'herb') return t.includes('warm') ? 'warm' : 'temperate';
	return 'temperate';
}

const SEASONS_ZH = {
	warm: ['春季', '夏季', '秋季'],
	cool: ['春季', '秋季', '冬季'],
	temperate: ['春季', '夏季', '秋季'],
	indoor: ['四季皆宜']
};
const CLIMATE_ZH = {
	warm: '喜温暖 · 怕霜冻',
	cool: '喜凉爽 · 耐轻寒',
	temperate: '适应性广 · 多年生',
	indoor: '室内常绿 · 四季生长'
};

function parseHeightClass(text) {
	const t = String(text || '').toLowerCase();
	const ft = t.match(/(\d+(?:\.\d+)?)\s*(?:-|to)?\s*(\d+(?:\.\d+)?)?\s*(?:ft|feet|foot)/);
	const inch = t.match(/(\d+(?:\.\d+)?)\s*(?:-|to)?\s*(\d+(?:\.\d+)?)?\s*(?:in|inch|inches)/);
	let maxFt = 0;
	if (ft) maxFt = Number(ft[2] || ft[1]);
	else if (inch) maxFt = Number(inch[2] || inch[1]) / 12;
	if (!maxFt) return 'm';
	if (maxFt <= 1.2) return 's';
	if (maxFt <= 3.5) return 'm';
	if (maxFt <= 9) return 'l';
	return 't';
}

/* ------------------------------------------------------------------ */
/* 视觉原型（程序化 SVG 渲染器使用）                                    */
/* ------------------------------------------------------------------ */
function hashString(str) {
	let h = 2166136261;
	for (let i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

function mulberry32(seed) {
	let a = seed >>> 0;
	return () => {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function includeAny(text, words) {
	return words.some((w) => text.includes(w));
}

/** 从学名中取属名（用于纠正仅凭花色/品种名误判花型的问题） */
function scientificGenus(v) {
	return String(v.scientific_name || '').trim().split(/\s+/)[0] || '';
}

/**
 * 属名 -> 花型子模板。
 * 之前按英文关键词匹配时，Zinnia 'Carmine Rose' 之类会因出现 rose 被画成月季，
 * 金鱼草/百日草/万寿菊等也大量串型；这里优先按学名属名归类。
 */
const FLOWER_GENUS_SUB = {
	Helianthus: 'sunflower', Tithonia: 'sunflower',
	Antirrhinum: 'snapdragon',
	Zinnia: 'zinnia',
	Matthiola: 'stock',
	Eustoma: 'eustoma',
	Tagetes: 'marigold',
	Callistephus: 'aster',
	Cosmos: 'cosmos',
	Lathyrus: 'sweetpea',
	Viola: 'pansy',
	Delphinium: 'delphinium', Consolida: 'delphinium',
	Scabiosa: 'scabiosa',
	Helichrysum: 'strawflower', Rhodanthe: 'strawflower', Xeranthemum: 'strawflower', Ammobium: 'strawflower',
	Gomphrena: 'globe', Craspedia: 'globe', Echinops: 'globe',
	Lupinus: 'lupine', Baptisia: 'lupine', Amorpha: 'lupine',
	Asclepias: 'milkweed',
	Rudbeckia: 'coneflower', Echinacea: 'coneflower', Ratibida: 'coneflower', Silphium: 'coneflower',
	Calendula: 'calendula',
	Limonium: 'cluster',
	Papaver: 'poppy', Eschscholzia: 'poppy', Anemone: 'poppy',
	Tropaeolum: 'nasturtium',
	Dianthus: 'dianthus',
	Centaurea: 'thistle', Eryngium: 'thistle', Cynara: 'thistle', Carthamus: 'thistle',
	Impatiens: 'trumpet', Nicotiana: 'trumpet', Ipomoea: 'trumpet', Petunia: 'trumpet', Mimulus: 'trumpet', Lobelia: 'trumpet', Mitchella: 'trumpet',
	Phlox: 'cluster', Nigella: 'cluster', Lobularia: 'cluster', Gypsophila: 'cluster', Monarda: 'cluster',
	Ageratum: 'cluster', Eutrochium: 'cluster', Vernonia: 'cluster', Achillea: 'cluster', Euphorbia: 'cluster',
	Cynoglossum: 'cluster', Phacelia: 'cluster', Spigelia: 'cluster', Polemonium: 'cluster', Pycnanthemum: 'cluster',
	Asarum: 'cluster', Podophyllum: 'cluster', Hydrangea: 'hydrangea',
	Clarkia: 'fourpetal', Oenothera: 'fourpetal',
	Aquilegia: 'columbine',
	Salvia: 'salvia', Lavandula: 'lavender', Verbena: 'verbena', Digitalis: 'foxglove', Alcea: 'hollyhock',
	Solidago: 'solidago', Liatris: 'liatris', Physostegia: 'spike', Tiarella: 'spike',
	Chelone: 'bell', Penstemon: 'bell', Heuchera: 'bell', Moluccella: 'bell', Cerinthe: 'bell',
	Amaranthus: 'amaranth', Atriplex: 'amaranth',
	Trillium: 'trillium',
	Symphyotrichum: 'aster', Stokesia: 'daisy', Coreopsis: 'daisy', Gaillardia: 'daisy', Tanacetum: 'daisy', Senecio: 'daisy',
	Dahlia: 'dahlia',
	Trachymene: 'umbel', Ammi: 'umbel', Daucus: 'umbel', Bupleurum: 'umbel', Zizia: 'umbel',
	Agrostemma: 'fivepetal', Catharanthus: 'fivepetal', Claytonia: 'fivepetal', Chamaecrista: 'fivepetal', Callirhoe: 'fivepetal',
	Pelargonium: 'geranium', Geranium: 'geranium',
	Rosa: 'rose',
	Lilium: 'lily', Erythronium: 'lily',
	Tulipa: 'tulip',
	Dicentra: 'bleedingheart',
	Hibiscus: 'hibiscus',
	Paeonia: 'peony',
	Iris: 'iris',
	Sisyrinchium: 'sixpetal',
	Tradescantia: 'spiderwort',
	Brassica: 'ornamental_kale'
};

function pickFlowerSub(v, seed) {
	const genus = scientificGenus(v);
	const text = `${v.name} ${v.slug} ${v.shape} ${v.scientific_name}`.toLowerCase();
	if (genus === 'Celosia') {
		// 鸡冠花（cristata）画成绒质鸡冠，羽状鸡冠（plumosa）画成穗状花羽
		return /plume|plumosa|pampas|feather/.test(text) ? 'celosia_plume' : 'celosia_crest';
	}
	if (FLOWER_GENUS_SUB[genus]) return FLOWER_GENUS_SUB[genus];
	// 兜底：仅按形态/名称关键词判断，使用词边界避免把颜色词（rose/lavender 等）当作植物名
	const t = `${v.name} ${v.slug} ${v.shape}`.toLowerCase();
	if (/\bsunflower\b/.test(t)) return 'sunflower';
	if (/\btulip\b/.test(t)) return 'tulip';
	if (/\b(lily|lilium)\b/.test(t)) return 'lily';
	if (/\bpoppy\b/.test(t)) return 'poppy';
	if (/\b(pansy|viola)\b/.test(t)) return 'pansy';
	if (/\borchid\b/.test(t)) return 'orchid';
	if (/\b(rose|peony|dahlia|marigold|carnation|dianthus|ranunculus|cockscomb)\b/.test(t)) return 'rose';
	if (/\b(lavender|salvia|snapdragon|delphinium|lupin|liatris|veronica|verbena|stock|foxglove|digitalis|hollyhock|larkspur)\b/.test(t)) return 'spike';
	if (/\b(daisy|black-eyed|coneflower|echinacea|cosmos|aster|rudbeckia|calendula|coreopsis|gaillardia|yarrow|achillea|gerbera|osteospermum)\b/.test(t)) return 'daisy';
	if (/\b(bell|campanula|bluebell)\b/.test(t)) return 'bell';
	if (/\b(hydrangea|clover|phlox|sweet alyssum|lobularia|gypsophila)\b/.test(t)) return 'cluster';
	const rng = mulberry32(seed + 11);
	const arr = ['daisy', 'spike', 'cluster', 'poppy', 'bell'];
	return arr[Math.floor(rng() * arr.length)];
}

function chooseArch(v) {
	const cat = v.category;
	const t = `${v.name} ${v.slug} ${v.shape} ${v.plant_height} ${v.scientific_name}`.toLowerCase();
	const seed = hashString(v.slug);
	const rng = mulberry32(seed);

	switch (cat) {
		case 'tomato':
			return { arch: 'vine', sub: 'tomato' };
		case 'pepper':
			return { arch: 'bush', sub: 'pepper' };
		case 'eggplant':
			return { arch: 'bush', sub: 'eggplant' };
		case 'lettuce':
			return { arch: 'rosette', sub: 'lettuce' };
		case 'herb': {
			if (includeAny(t, ['lavender', 'rosemary', 'thyme', 'oregano', 'sage', 'hyssop', 'savory', 'marjoram'])) {
				return { arch: 'bush', sub: 'herb_spike' };
			}
			if (includeAny(t, ['parsley', 'cilantro', 'dill', 'fennel', 'caraway', 'chervil', 'anise'])) {
				return { arch: 'bush', sub: 'herb_feathery' };
			}
			if (includeAny(t, ['chamomile', 'calendula', 'echinacea', 'borage', 'chicory'])) {
				return { arch: 'bush', sub: 'herb_daisy' };
			}
			return { arch: 'bush', sub: 'herb_leafy' };
		}
		case 'bean':
			return includeAny(t, ['pole', 'climbing', 'vine', 'runner']) || /5-|6-|8-|10-/.test(t)
				? { arch: 'vine', sub: 'bean' }
				: { arch: 'bush', sub: 'bean_bush' };
		case 'pea':
			return /dwarf|bush|18-24|12-18|2-3/.test(t) && !includeAny(t, ['tall', 'climbing'])
				? { arch: 'bush', sub: 'pea_bush' }
				: { arch: 'vine', sub: 'pea' };
		case 'squash':
			return { arch: 'groundvine', sub: 'squash' };
		case 'root-vegetable':
			return { arch: 'rosette', sub: 'root' };
		case 'brassica': {
			if (includeAny(t, ['kale', 'collard', 'mustard', 'mizuna', 'arugula', 'tatsoi', 'bok choy', 'pac choi'])) {
				return { arch: 'rosette', sub: 'kale' };
			}
			if (includeAny(t, ['broccoli', 'romanesco', 'cauliflower', 'broccolini'])) {
				return { arch: 'rosette', sub: 'broccoli' };
			}
			if (includeAny(t, ['brussels sprout'])) return { arch: 'stalk', sub: 'brussels' };
			return { arch: 'rosette', sub: 'cabbage' };
		}
		case 'microgreen':
			return { arch: 'microgreen', sub: 'tray' };
		case 'allium': {
			const sci = String(v.scientific_name || '').toLowerCase();
			if (sci.includes('allium tuberosum') || sci.includes('allium schoenoprasum')) return { arch: 'stalk', sub: 'allium_chive' };
			if (sci.includes('allium cepa')) return { arch: 'rosette', sub: 'allium_bulb' };
			if (/porrum|fistulosum/.test(sci) || includeAny(t, ['leek', 'scallion', 'green onion', 'bunching', 'shoot'])) return { arch: 'tuft', sub: 'allium_shoot' };
			if (/sativum|ampeloprasum/.test(sci)) return { arch: 'rosette', sub: 'allium_garlic' };
			if (/hollandicum|giganteum/.test(sci) || includeAny(t, ['globe', 'flower head', 'star-shaped', 'blossom'])) return { arch: 'stalk', sub: 'allium_globe' };
			return { arch: 'rosette', sub: 'allium_bulb' };
		}
		case 'corn':
			return { arch: 'stalk', sub: 'corn' };
		case 'berry': {
			const sci = String(v.scientific_name || '').toLowerCase();
			if (includeAny(t, ['strawberry']) || sci.startsWith('fragaria')) return { arch: 'groundcover', sub: 'strawberry' };
			if (includeAny(t, ['blueberry', 'honeyberry', 'haskap']) || sci.startsWith('vaccinium')) return { arch: 'bush', sub: 'berry_bush' };
			if (includeAny(t, ['raspberry', 'blackberry', 'bramble']) || sci.startsWith('rubus')) return { arch: 'bush', sub: 'bramble' };
			return { arch: 'bush', sub: 'berry_bush' };
		}
		case 'melon': {
			const sci = String(v.scientific_name || '').toLowerCase();
			return { arch: 'groundvine', sub: sci.includes('citrullus') || /watermelon/.test(t) ? 'watermelon' : 'melon' };
		}
		case 'cucumber':
			return { arch: 'vine', sub: 'cucumber' };
		case 'fruit-tree':
			return { arch: 'tree', sub: 'fruit_tree' };
		case 'nut-tree':
			return { arch: 'tree', sub: 'nut_tree' };
		case 'shade-tree':
			return { arch: 'tree', sub: 'shade_tree' };
		case 'ornamental-tree':
			return { arch: 'tree', sub: 'ornamental_tree' };
		case 'flower': {
			const genus = scientificGenus(v);
			if (genus === 'Brassica') return { arch: 'rosette', sub: 'kale' };
			if (genus === 'Clematis') return { arch: 'vine', sub: 'clematis' };
			return { arch: 'flower', sub: pickFlowerSub(v, seed) };
		}
		case 'rose':
			return { arch: 'rose', sub: 'rose' };
		case 'grass': {
			if (includeAny(t, ['bamboo'])) return { arch: 'grass', sub: 'bamboo' };
			if (includeAny(t, ['fountain', 'feather', 'pampas', 'plume', 'miscanthus', 'fescue', 'blue oat', 'hair grass'])) return { arch: 'grass', sub: 'plume' };
			return { arch: 'grass', sub: 'tuft' };
		}
		case 'ground-cover':
			return { arch: 'groundcover', sub: 'spread' };
		case 'houseplant': {
			if (includeAny(t, ['monstera'])) return { arch: 'houseplant', sub: 'monstera' };
			if (includeAny(t, ['fiddle', 'rubber', 'ficus'])) return { arch: 'houseplant', sub: 'fiddle' };
			if (includeAny(t, ['pothos', 'ivy', 'trailing', 'philodendron', 'string', 'hoya'])) return { arch: 'houseplant', sub: 'trailing' };
			if (includeAny(t, ['snake', 'sansevieria', 'dracaena'])) return { arch: 'houseplant', sub: 'snake' };
			if (includeAny(t, ['zz', 'zamioculcas'])) return { arch: 'houseplant', sub: 'zz' };
			if (includeAny(t, ['fern', 'nephrolepis'])) return { arch: 'houseplant', sub: 'fern' };
			if (includeAny(t, ['palm', 'chamaedorea'])) return { arch: 'houseplant', sub: 'palm' };
			if (includeAny(t, ['peace lily', 'spathiphyllum', 'anthurium'])) return { arch: 'houseplant', sub: 'lily' };
			return { arch: 'houseplant', sub: 'leafy' };
		}
		case 'succulent': {
			if (/adenium|desert rose/.test(t)) return { arch: 'succulent', sub: 'desert_rose' };
			if (includeAny(t, ['cactus', 'ferocactus', 'barrel', 'prickly pear', 'opuntia'])) return { arch: 'succulent', sub: 'cactus' };
			if (includeAny(t, ['pearls', 'ceropegia', 'trailing', 'burro'])) return { arch: 'succulent', sub: 'pearls' };
			if (includeAny(t, ['jade', 'crassula', 'kalanchoe'])) return { arch: 'succulent', sub: 'jade' };
			if (includeAny(t, ['lithops', 'living stone'])) return { arch: 'succulent', sub: 'lithops' };
			if (includeAny(t, ['haworthia', 'zebra', 'aloe', 'agave'])) return { arch: 'succulent', sub: 'spiky' };
			return { arch: 'succulent', sub: 'rosette' };
		}
		case 'vine':
			return { arch: 'vine', sub: scientificGenus(v) === 'Clematis' ? 'clematis' : 'climber' };
		case 'native-wildflower': {
			if (scientificGenus(v) === 'Clematis') return { arch: 'vine', sub: 'clematis' };
			return { arch: 'flower', sub: pickFlowerSub(v, seed) };
		}
		case 'shrub': {
			const genus = scientificGenus(v);
			if (genus === 'Hydrangea') return { arch: 'shrub', sub: 'hydrangea' };
			if (genus === 'Hibiscus') return { arch: 'shrub', sub: 'hibiscus' };
			if (genus === 'Syringa') return { arch: 'shrub', sub: 'lilac' };
			if (genus === 'Rhododendron') return { arch: 'shrub', sub: 'rhodo' };
			return includeAny(t, ['berry', 'holly', 'viburnum', 'currant', 'gooseberry'])
				? { arch: 'shrub', sub: 'berry_bush' }
				: { arch: 'shrub', sub: 'flower_bush' };
		}
		case 'tropical': {
			if (includeAny(t, ['banana', 'musa'])) return { arch: 'tropical', sub: 'banana' };
			if (includeAny(t, ['palm', 'coconut'])) return { arch: 'tropical', sub: 'palm' };
			if (includeAny(t, ['hibiscus'])) return { arch: 'tropical', sub: 'hibiscus' };
			if (includeAny(t, ['pineapple', 'ananas'])) return { arch: 'tropical', sub: 'pineapple' };
			if (includeAny(t, ['bird of paradise', 'strelitzia'])) return { arch: 'tropical', sub: 'bird' };
			return { arch: 'tropical', sub: 'broadleaf' };
		}
		default:
			return { arch: 'bush', sub: 'generic' };
	}
}

/* ------------------------------------------------------------------ */
/* 翻译词典                                                            */
/* ------------------------------------------------------------------ */
const PEST_ZH = [
	[/tomato hornworm|hornworm/g, '番茄天蛾幼虫'],
	[/tobacco hornworm/g, '烟草天蛾幼虫'],
	[/cabbage worm|imported cabbageworm|cabbage looper|loopers?/g, '菜青虫'],
	[/aphids?/g, '蚜虫'],
	[/whitefl(y|ies)/g, '粉虱'],
	[/flea beetles?/g, '跳甲'],
	[/cutworms?/g, '地老虎'],
	[/slugs?/g, '蛞蝓'],
	[/snails?/g, '蜗牛'],
	[/caterpillars?/g, '毛毛虫'],
	[/leafminers?/g, '潜叶蝇'],
	[/spider mites?/g, '红蜘蛛'],
	[/thrips?/g, '蓟马'],
	[/mealybugs?/g, '粉蚧'],
	[/scale insects?|scales?/g, '介壳虫'],
	[/borers?/g, '蛀虫'],
	[/beetles?/g, '甲虫'],
	[/Japanese beetles?/g, '日本金龟子'],
	[/Colorado potato beetles?/g, '马铃薯甲虫'],
	[/leafhoppers?/g, '叶蝉'],
	[/root maggots?/g, '根蛆'],
	[/grasshoppers?/g, '蝗虫'],
	[/nematodes?/g, '线虫'],
	[/squash bugs?/g, '南瓜蝽'],
	[/squash vine borers?/g, '南瓜藤透翅蛾'],
	[/cucumber beetles?/g, '黄瓜甲虫'],
	[/stink bugs?/g, '椿象'],
	[/leaf miner/g, '潜叶蝇'],
	[/armyworms?/g, '黏虫'],
	[/deer/g, '鹿'],
	[/rabbits?/g, '兔子'],
	[/squirrels?/g, '松鼠'],
	[/birds?/g, '鸟类'],
	[/mice|voles?/g, '田鼠'],
	[/cabbage root maggots?/g, '甘蓝根蛆'],
	[/onion maggots?/g, '葱蛆'],
	[/carrot rust flies?/g, '胡萝卜茎蝇'],
	[/potato beetles?/g, '马铃薯甲虫'],
	[/tarnished plant bugs?/g, '牧草盲蝽'],
	[/spittlebugs?/g, '沫蝉'],
	[/crickets?/g, '蟋蟀'],
	[/caterpillar/g, '毛毛虫'],
	[/weevils?/g, '象甲'],
	[/sawflies?/g, '叶蜂'],
	[/psyllids?/g, '木虱'],
	[/flea beetle/g, '跳甲']
];

const DISEASE_ZH = [
	[/late blight/g, '晚疫病'],
	[/early blight/g, '早疫病'],
	[/blossom end rot/g, '脐腐病'],
	[/fusarium wilt/g, '枯萎病'],
	[/verticillium wilt/g, '黄萎病'],
	[/bacterial wilt/g, '青枯病'],
	[/bacterial spot/g, '细菌性斑点病'],
	[/bacterial leaf spot/g, '细菌性叶斑病'],
	[/powdery mildew/g, '白粉病'],
	[/downy mildew/g, '霜霉病'],
	[/black spot/g, '黑斑病'],
	[/leaf spot/g, '叶斑病'],
	[/septoria leaf spot/g, '斑枯病'],
	[/rust/g, '锈病'],
	[/mosaic virus/g, '花叶病毒'],
	[/tobacco mosaic/g, '烟草花叶病毒'],
	[/root rot/g, '根腐病'],
	[/damping off/g, '猝倒病'],
	[/anthracnose/g, '炭疽病'],
	[/botrytis|gray mold|grey mold/g, '灰霉病'],
	[/clubroot/g, '根肿病'],
	[/fire blight/g, '火疫病'],
	[/cedar apple rust/g, '雪松苹果锈病'],
	[/apple scab|scab/g, '疮痂病'],
	[/canker/g, '溃疡病'],
	[/wilt/g, '萎蔫病'],
	[/rot/g, '腐烂病'],
	[/blight/g, '疫病'],
	[/mildew/g, '霉病'],
	[/virus/g, '病毒病'],
	[/fungal/g, '真菌病'],
	[/stem rot/g, '茎腐病'],
	[/fruit rot/g, '果腐病'],
	[/ring spot/g, '环斑病'],
	[/smut/g, '黑粉病'],
	[/gall/g, '瘿瘤'],
	[/crown rot/g, '冠腐病'],
	[/southern blight/g, '南方疫病'],
	[/nematodes?/g, '线虫病']
];

function translateList(text, dict, fallbackLabel = '待观察') {
	const parts = String(text || '')
		.split(/[;,]/)
		.map((s) => s.trim())
		.filter((s) => s && s.toLowerCase() !== 'none' && s.toLowerCase() !== 'null');
	if (!parts.length) return [];
	const seen = new Set();
	const out = [];
	for (const part of parts) {
		let zh = part;
		let hit = false;
		for (const [re, replacement] of dict) {
			re.lastIndex = 0;
			if (re.test(part)) {
				zh = replacement;
				hit = true;
				break;
			}
		}
		if (!hit) {
			// 尝试关键词翻译，否则保留原文并标注
			zh = part;
		}
		if (!seen.has(zh)) {
			seen.add(zh);
			out.push(zh);
		}
	}
	return out;
}

const COMPANION_ZH = {
	'Marigolds': '万寿菊', 'Marigold': '万寿菊', 'Nasturtiums': '旱金莲', 'Nasturtium': '旱金莲',
	'Black Walnut': '黑核桃', 'Black Walnut Trees': '黑核桃', 'Fennel': '茴香', 'Chives': '细香葱',
	'Lavender': '薰衣草', 'Carrots': '胡萝卜', 'Carrot': '胡萝卜', 'Lettuce': '生菜',
	'Sunflowers': '向日葵', 'Sunflower': '向日葵', 'Eucalyptus': '桉树', 'Tomatoes': '番茄', 'Tomato': '番茄',
	'Basil': '罗勒', 'Parsley': '欧芹', 'Garlic': '大蒜', 'Radishes': '萝卜', 'Radish': '萝卜',
	'Cosmos': '波斯菊', 'Dill': '莳萝', 'Sweet Alyssum': '香雪球', 'Alyssum': '香雪球',
	'Brassicas': '甘蓝类', 'Brassica': '甘蓝', 'Corn': '玉米', 'Catmint': '猫薄荷', 'Oregano': '牛至',
	'Spinach': '菠菜', 'Onions': '洋葱', 'Onion': '洋葱', 'Beans': '豆类', 'Bean': '豆类',
	'Mint': '薄荷', 'Petunias': '矮牵牛', 'Petunia': '矮牵牛', 'Zinnia': '百日草', 'Zinnias': '百日草',
	'Rosemary': '迷迭香', 'Catnip': '猫薄荷', 'Ferns': '蕨类', 'Fern': '蕨类', 'Peppers': '辣椒',
	'Pepper': '辣椒', 'Strawberries': '草莓', 'Strawberry': '草莓', 'Broccoli': '西兰花',
	'Impatiens': '凤仙花', 'Astilbe': '落新妇', 'Hostas': '玉簪', 'Hosta': '玉簪', 'Thyme': '百里香',
	'Cucumber': '黄瓜', 'Yarrow': '蓍草', 'Borage': '琉璃苣', 'Wild Ginger': '细辛', 'Sage': '鼠尾草',
	'Potatoes': '马铃薯', 'Potato': '马铃薯', 'Cabbage': '卷心菜', 'Comfrey': '聚合草',
	'Peas': '豌豆', 'Pea': '豌豆', 'Pole Beans': '蔓生菜豆', 'Roses': '月季', 'Rose': '月季',
	'Large Trees': '大型树木', 'Wild Bergamot': '美国薄荷', 'Clematis': '铁线莲', 'Apple': '苹果',
	'Fruit Trees': '果树', 'Alliums': '葱蒜类', 'Beets': '甜菜', 'Beet': '甜菜', 'Celery': '芹菜',
	'Leeks': '韭葱', 'Leek': '韭葱', 'Parsnips': '欧防风', 'Swiss Chard': '甜菜叶', 'Kale': '羽衣甘蓝',
	'Cauliflower': '花椰菜', 'Brussels Sprouts': '抱子甘蓝', 'Eggplant': '茄子', 'Melons': '甜瓜',
	'Melon': '甜瓜', 'Squash': '南瓜', 'Pumpkins': '南瓜', 'Blueberries': '蓝莓', 'Grapes': '葡萄',
	'Citrus': '柑橘', 'Asparagus': '芦笋', 'Rhubarb': '大黄', 'Chamomile': '洋甘菊',
	'Horseradish': '辣根', 'Oregano': '牛至', 'Geraniums': '天竺葵', 'Cilantro': '香菜',
	'Coriander': '香菜', 'Mustard': '芥菜', 'Alfalfa': '苜蓿', 'Clover': '三叶草', 'Buckwheat': '荞麦',
	'Poppy': '罂粟', 'Flax': '亚麻', 'Tansy': '菊蒿', 'Wormwood': '苦艾', 'Southernwood': '南方蒿',
	'Hyssop': '神香草', 'Savory': '香薄荷', 'Marjoram': '马郁兰', 'Sorrel': '酸模',
	'Strawberry': '草莓', 'Horseradish': '辣根', 'Raspberries': '树莓', 'Blackberries': '黑莓',
	'Grapes': '葡萄', 'Peach': '桃', 'Pear': '梨', 'Plum': '李', 'Cherry': '樱桃',
	'Walnut': '核桃', 'Pecan': '山核桃', 'Pine': '松树', 'Oak': '橡树', 'Maple': '枫树',
	'Willow': '柳树', 'Poplar': '杨树', 'Birch': '桦树', 'Elm': '榆树', 'Ash': '白蜡树',
	'Dogwood': '四照花', 'Magnolia': '玉兰', 'Azalea': '杜鹃', 'Rhododendron': '杜鹃',
	'Lupine': '羽扇豆', 'Lupin': '羽扇豆', 'Feverfew': '小白菊', 'Pyrethrum': '除虫菊',
	'Dahlias': '大丽花', 'Dahlia': '大丽花', 'Gladiolus': '唐菖蒲', 'Iris': '鸢尾', 'Tulips': '郁金香',
	'Tulip': '郁金香', 'Daffodils': '水仙', 'Hyacinths': '风信子', 'Allium': '葱蒜',
	'Bush Beans': '矮生菜豆', 'Corn': '玉米', 'Cucumbers': '黄瓜', 'Squash': '南瓜'
};

function companionZh(name) {
	const n = String(name || '').trim();
	if (COMPANION_ZH[n]) return COMPANION_ZH[n];
	// 尝试单复数 / 大小写
	for (const [k, v] of Object.entries(COMPANION_ZH)) {
		if (k.toLowerCase() === n.toLowerCase()) return v;
		if (`${k.toLowerCase()}s` === n.toLowerCase() || k.toLowerCase() === `${n.toLowerCase()}s`) return v;
	}
	return n;
}

const SOURCE_TYPE_ZH = {
	breeder: '种子商',
	usda: '美国农业部',
	extension: '农技推广站',
	'botanical-garden': '植物园'
};

const SOURCE_LABEL_ZH = {
	"Johnny's Selected Seeds": 'Johnny 精选种子',
	'USDA FoodData Central': '美国农业部食物数据中心',
	'NC State Extension': '北卡州立大学推广站',
	'UGA Extension': '佐治亚大学推广站',
	'Missouri Botanical Garden': '密苏里植物园',
	'USDA PLANTS Database': '美国农业部植物数据库'
};

const MONTH_ZH = ['', '1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
const MONTH_MAP = {
	january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
	august: 8, september: 9, october: 10, november: 11, december: 12,
	jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12
};
function monthNumber(name) {
	if (!name) return null;
	const key = String(name).toLowerCase().trim();
	if (MONTH_MAP[key]) return MONTH_MAP[key];
	return null;
}

function frostZh(text) {
	const s = String(text || '').trim();
	if (!s || /^none$/i.test(s)) return '无霜';
	const [mon, day] = s.split(/\s+/);
	const m = MONTH_MAP[(mon || '').toLowerCase()];
	return m ? `${m}月${day || ''}日` : s;
}

function seedLabel(sowingMethod) {
	const t = String(sowingMethod || '').toLowerCase();
	const parts = [];
	if (t.includes('indoor') || t.includes('transplant')) parts.push('可室内育苗');
	if (t.includes('direct')) parts.push('可露地直播');
	if (t.includes('both')) parts.push('育苗或直播均可');
	if (!parts.length) return '按播种日历操作';
	return parts.join('，');
}

/* ------------------------------------------------------------------ */
/* 英制度量与土壤描述中文化                                            */
/* ------------------------------------------------------------------ */
const CM_PER_INCH = 2.54;
const CM_PER_FOOT = 30.48;

function normalizeNumber(n) {
	return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

/** 将厘米数值格式化为中文公制文本：小于 1 米用厘米，否则用米。 */
function metricText(a, b) {
	let lo = a;
	let hi = b ?? a;
	if (lo > hi) [lo, hi] = [hi, lo];
	const useMeter = hi >= 100;
	const unit = useMeter ? '米' : '厘米';
	const f = (cm) => (useMeter ? normalizeNumber(Math.round((cm / 100) * 10) / 10) : String(Math.round(cm)));
	if (Math.abs(lo - hi) < 0.5) return `约 ${f(lo)} ${unit}`;
	return `${f(lo)}–${f(hi)} ${unit}`;
}

function unitToCm(value, unit) {
	const u = unit.toLowerCase();
	if (u.startsWith('ft') || u.startsWith('foot') || u.startsWith('feet') || u === "'" || u === '′') {
		return value * CM_PER_FOOT;
	}
	return value * CM_PER_INCH;
}

/** 把一段文本里的英制长度区间/单值转换为中文公制文本。 */
function convertLengths(s) {
	const re = /(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*(feet|foot|ft\.?|inches|inch|in\.?|'|")/gi;
	const matches = [...s.matchAll(re)];
	return matches.map((m) => {
		const a = unitToCm(Number(m[1]), m[3]);
		const b = m[2] != null ? unitToCm(Number(m[2]), m[3]) : null;
		return metricText(a, b);
	});
}

/** 将株高、株距等英制测量值翻译为中文公制描述。 */
function measurementZh(raw, kind = 'height') {
	let s = String(raw || '').trim();
	if (!s) return '';
	s = s.replace(/[–—−]/g, '-').replace(/″/g, '"').replace(/′/g, "'").replace(/\s+/g, ' ');

	// 播种密度 / 育苗盘 / 每千平方英尺等非长度描述
	if (kind === 'spacing' && /dense|broadcast|sow|seed|plug|sod|tray|sq\.? ?ft|acre|\boz\b|ounce|grams?|\btbsp\b|tablespoon/i.test(s)) {
		const tray = s.match(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*(oz|ounces?|grams?|\bg\b|tbsp|tablespoons?)\b[^;]*?tray/i);
		if (tray) {
			const unit = tray[3].toLowerCase();
			const a = Number(tray[1]);
			const b = tray[2] != null ? Number(tray[2]) : a;
			if (unit === 'tbsp' || unit.startsWith('tablespoon')) {
				return `每 10×20 育苗盘约 ${normalizeNumber(a)}${b !== a ? '–' + normalizeNumber(b) : ''} 汤匙`;
			}
			if (unit.startsWith('oz') || unit.startsWith('ounce')) {
				const lo = normalizeNumber(a * 28.35);
				const hi = normalizeNumber(b * 28.35);
				return `每 10×20 育苗盘约 ${b !== a ? `${lo}–${hi}` : lo} 克`;
			}
			return `每 10×20 育苗盘约 ${b !== a ? `${normalizeNumber(a)}–${normalizeNumber(b)}` : normalizeNumber(a)} 克`;
		}
		const gramTray = s.match(/(\d+(?:\.\d+)?)\s*grams?\s*per\s*tray/i);
		if (gramTray) return `每盘约 ${normalizeNumber(Number(gramTray[1]))} 克种子`;
		const sqft = s.match(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*lbs?\s*(?:per|\/)\s*1000\s*sq\.?\s*ft/i);
		if (sqft) {
			const a = Number(sqft[1]);
			const b = sqft[2] != null ? Number(sqft[2]) : a;
			return `约 ${b !== a ? `${normalizeNumber(a)}–${normalizeNumber(b)}` : normalizeNumber(a)} 磅/千平方英尺`;
		}
		const acre = s.match(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*lbs?\s*(?:per|\/)\s*acre/i);
		if (acre) {
			const a = Number(acre[1]);
			const b = acre[2] != null ? Number(acre[2]) : a;
			return `约 ${b !== a ? `${normalizeNumber(a)}–${normalizeNumber(b)}` : normalizeNumber(a)} 磅/英亩`;
		}
		if (/no spacing|not applicable/i.test(s)) return '无需留株距，可密集播种';
		if (/sod|plug/i.test(s)) {
			const metrics = convertLengths(s);
			return metrics.length ? `草皮或穴盘苗，间距${metrics[0]}` : '采用草皮铺设或穴盘苗移栽';
		}
		if (/dense|broadcast/i.test(s)) return '密播，可撒播或密集育苗';
		if (/light seeding/i.test(s)) return '稀播，按育苗盘说明撒播';
	}

	// 英尺+英寸双侧区间：1 ft. 0 in. - 3 ft. 8 in.
	const fi = s.match(/(\d+(?:\.\d+)?)\s*(?:ft\.?|feet|foot)\s*(\d+(?:\.\d+)?)\s*(?:in\.?|inches?)\s*-\s*(\d+(?:\.\d+)?)\s*(?:ft\.?|feet|foot)\s*(\d+(?:\.\d+)?)\s*(?:in\.?|inches?)/i);
	if (fi) {
		const a = Number(fi[1]) * CM_PER_FOOT + Number(fi[2]) * CM_PER_INCH;
		const b = Number(fi[3]) * CM_PER_FOOT + Number(fi[4]) * CM_PER_INCH;
		return metricText(a, b);
	}

	// “under 2 feet” 一类上限描述
	const under = s.match(/under\s+(\d+(?:\.\d+)?)\s*(feet|foot|ft\.?|inches|inch|in\.?)/i);
	if (under) return `不超过${metricText(unitToCm(Number(under[1]), under[2]))}`;

	const metrics = convertLengths(s);
	if (!metrics.length) {
		return kind === 'spacing' ? '按品种说明调整' : '中等';
	}

	if (kind === 'spacing') {
		// 双区间：分别识别株距、行距/支架/标准型与矮化型
		if (metrics.length >= 2) {
			const [first, second] = metrics;
			if (/poles/i.test(s)) return `株距${first}，支架间距${second}`;
			if (/dwarf/i.test(s) && /standard/i.test(s)) {
				const dwarfIdx = s.search(/dwarf/i);
				const standardIdx = s.search(/standard/i);
				return dwarfIdx < standardIdx ? `矮化型${first}，标准型${second}` : `标准型${first}，矮化型${second}`;
			}
			if (/hedging/i.test(s) && /specimen/i.test(s)) return `绿篱株距${first}，孤植${second}`;
			if (/screening/i.test(s) && /specimen/i.test(s)) return `列植屏障${first}，孤植${second}`;
			if (/row/i.test(s)) return `株距${first}，行距${second}`;
			if (/between plants/i.test(s) && /between rows/i.test(s)) return `株距${first}，行距${second}`;
			return `株距${first}，行距${second}`;
		}
		const m = metrics[0];
		if (/from structures/i.test(s)) return `与建筑保持${m}`;
		if (/from other (?:large )?(?:plants|trees)/i.test(s)) return `与其他植物保持${m}`;
		if (/from other plants/i.test(s)) return `与其他植物保持${m}`;
		if (/hedging/i.test(s)) return `绿篱株距${m}`;
		if (/along trellis/i.test(s)) return `沿支架株距${m}`;
		if (/baby (?:leaf|greens)|closer for baby/i.test(s)) return `株距${m}（嫩叶可更密）`;
		if (/or contained/i.test(s)) return `株距${m}（盆栽可适当密植）`;
		if (/between plants|apart/i.test(s)) return `株距${m}`;
		return `株距${m}`;
	}

	// 株高
	if (metrics.length >= 2) return `约 ${metrics[0]}`;
	let out = metrics[0];
	if (/indoors/i.test(s)) out += '（室内）';
	if (/or longer/i.test(s)) out += '或更高';
	if (/flower spikes/i.test(s)) out += '（含花序）';
	return out;
}

/** 将英文土壤描述按关键词翻译为简洁中文。 */
function translateSoil(raw) {
	const s = String(raw || '').trim();
	if (!s) return '';
	const low = s.toLowerCase();
	const parts = [];
	if (/well[- ]?drain/.test(low)) parts.push('排水良好');
	if (/\brich\b|\bfertile\b/.test(low)) parts.push('肥沃');
	if (/organic|compost|manure/.test(low)) parts.push('富含有机质');
	if (/\bdeep\b/.test(low)) parts.push('土层深厚');
	if (/\bloose\b/.test(low)) parts.push('疏松');
	if (/\bmoist\b/.test(low)) parts.push('湿润');
	if (/sandy|gravelly/.test(low)) parts.push('沙质');
	else if (/rocky|stones|rocks/.test(low)) parts.push('多石');
	if (/clay|heavier soils?|heavy soil/.test(low)) parts.push('可耐黏土');
	let texture = '土壤';
	if (/potting mix/.test(low)) texture = '盆栽基质';
	else if (/loam/.test(low)) texture = '壤土';
	else if (/garden soil/.test(low)) texture = '园土';
	else if (/sandy|gravelly/.test(low) && !/loam/.test(low)) texture = '沙质土';
	if (/adapt|tolerat|various soils|most soils|poor soil|lean|less fertile/i.test(low)) {
		if (/tolerat|poor soil|lean|less fertile/i.test(low)) parts.push('适应性强、耐贫瘠');
		else parts.push('适应性强');
	}
	if (!parts.length) return '疏松透气、排水良好的土壤';
	return `${parts.join('、')}的${texture}`;
}

/* ------------------------------------------------------------------ */
/* 主流程                                                              */
/* ------------------------------------------------------------------ */
console.log('读取 CSV：', CSV_DIR);
const categories = readCSV('categories.csv');
const varieties = readCSV('varieties.csv');

/**
 * 源 CSV 中有少量行的学名/类别与品种名、描述明显错配：
 * 例如 Chocolate Mint 被标成 Helianthus annuus（会显示成“向日葵”并画错花型），
 * Red Oak 被标成 Lactuca sativa（会显示成“生菜”），Desert Rose 被标成 Helianthus annuus。
 * 这里按 slug 做最小化修正，避免错误扩散到中文名、花型与插画。
 */
const VARIETY_FIXES = {
	'curly-parsley': { scientific_name: 'Petroselinum crispum' },
	'chocolate-mint': { scientific_name: 'Mentha × piperita' },
	'orange-mint': { scientific_name: 'Mentha × piperita' },
	'chocolate-basil': { scientific_name: 'Ocimum basilicum' },
	'silver-thyme': { scientific_name: 'Thymus vulgaris' },
	'italian-large-leaf-oregano': { scientific_name: 'Origanum vulgare' },
	'mammoth-dill': { scientific_name: 'Anethum graveolens' },
	'peppermint': { scientific_name: 'Mentha × piperita' },
	'lemon-thyme': { scientific_name: 'Thymus × citriodorus' },
	'apple-mint': { scientific_name: 'Mentha suaveolens' },
	'watermelon-radish': { scientific_name: 'Raphanus sativus' },
	'nelson-carrot': { scientific_name: 'Daucus carota' },
	'golden-beet': { scientific_name: 'Beta vulgaris' },
	'desert-rose': { scientific_name: 'Adenium obesum' },
	'red-oak': {
		scientific_name: 'Quercus rubra',
		plant_height: '60-80 feet',
		plant_spacing: '40-60 feet',
		days_to_harvest: '120',
		growing_season: 'Perennial, spring to fall',
		usda_zone_min: '3',
		usda_zone_max: '9',
		is_heirloom: 'false'
	},
	// 类别放错导致原型错误：蔬菜被归入 herb，葱类被归入根菜
	brilliant: { category: 'melon' },
	dragon: { category: 'root-vegetable' },
	'white-spear': { category: 'allium' },
	'ailsa-craig-sweet-onion': { category: 'allium' },
	'king-richard': { category: 'allium' }
};
for (const v of varieties) {
	const fix = VARIETY_FIXES[v.slug];
	if (fix) Object.assign(v, fix);
}
const zonesRaw = readCSV('zones.csv');
const calendarRaw = readCSV('planting_calendar.csv');
const companionRaw = readCSV('companion_plants.csv');
const nutritionRaw = readCSV('nutrition.csv');
const sourcesRaw = readCSV('sources.csv');

console.log(
	`数据量：${varieties.length} 物种 / ${calendarRaw.length} 日历 / ${companionRaw.length} 伴生 / ${nutritionRaw.length} 营养 / ${sourcesRaw.length} 来源`
);

const zones = zonesRaw.map((z) => {
	const minF = Number(z.min_temp_f);
	const maxF = Number(z.max_temp_f);
	return {
		number: Number(z.zone_number),
		minC: Math.round(((minF - 32) * 5) / 9),
		maxC: Math.round(((maxF - 32) * 5) / 9),
		lastFrostZh: frostZh(z.avg_last_frost),
		firstFrostZh: frostZh(z.avg_first_frost),
		growingSeasonDays: Number(z.growing_season_days)
	};
});

// 日历索引：variety_id -> zone -> entry（按数据库主键关联，避免重复 slug 串台）
const calendarById = new Map();
for (const row of calendarRaw) {
	if (!calendarById.has(row.variety_id)) calendarById.set(row.variety_id, {});
	const zone = Number(row.usda_zone);
	const entry = {};
	const pairs = [
		['indoor', row.indoor_sow_start, row.indoor_sow_end],
		['transplant', row.outdoor_transplant_start, row.outdoor_transplant_end],
		['direct', row.direct_sow_start, row.direct_sow_end],
		['harvest', row.harvest_start, row.harvest_end]
	];
	for (const [key, a, b] of pairs) {
		const s = monthNumber(a);
		const e = monthNumber(b);
		if (s && e) entry[key] = [s, e];
	}
	if (Object.keys(entry).length) {
		calendarById.get(row.variety_id)[String(zone)] = entry;
	}
}

const companionsById = new Map();
for (const row of companionRaw) {
	if (!companionsById.has(row.variety_id)) companionsById.set(row.variety_id, { beneficial: [], harmful: [] });
	const bucket = row.relationship === 'harmful' ? 'harmful' : 'beneficial';
	companionsById.get(row.variety_id)[bucket].push({
		name: row.companion_name,
		nameZh: companionZh(row.companion_name),
		reason: row.reason
	});
}

const nutritionById = new Map();
for (const row of nutritionRaw) {
	const fields = [
		['calories', '热量', '千卡'], ['protein_g', '蛋白质', '克'], ['fat_g', '脂肪', '克'],
		['carbohydrates_g', '碳水', '克'], ['fiber_g', '膳食纤维', '克'], ['sugar_g', '糖', '克'],
		['vitamin_a_mcg_rae', '维生素A', '微克'], ['vitamin_c_mg', '维生素C', '毫克'],
		['vitamin_e_mg', '维生素E', '毫克'], ['vitamin_k_mcg', '维生素K', '微克'],
		['vitamin_b6_mg', '维生素B6', '毫克'], ['folate_mcg', '叶酸', '微克'],
		['calcium_mg', '钙', '毫克'], ['iron_mg', '铁', '毫克'], ['magnesium_mg', '镁', '毫克'],
		['phosphorus_mg', '磷', '毫克'], ['potassium_mg', '钾', '毫克'], ['zinc_mg', '锌', '毫克'],
		['selenium_mcg', '硒', '微克']
	];
	const items = [];
	for (const [key, label, unit] of fields) {
		const val = row[key];
		if (val !== '' && val != null && !Number.isNaN(Number(val))) {
			items.push({ label, value: Number(val), unit });
		}
	}
	if (items.length) nutritionById.set(row.variety_id, { per100g: '每 100 克可食部分', items });
}

const sourcesById = new Map();
for (const row of sourcesRaw) {
	if (!sourcesById.has(row.variety_id)) sourcesById.set(row.variety_id, []);
	sourcesById.get(row.variety_id).push({
		label: SOURCE_LABEL_ZH[row.label] || row.label,
		url: row.url,
		type: row.type,
		typeZh: SOURCE_TYPE_ZH[row.type] || row.type
	});
}

const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

// 为每一行分配唯一 slug：首次出现保留原 slug，重复项追加类别名并递增编号
const usedSlugs = new Set();
const uniqueSlugById = new Map();
for (const v of varieties) {
	let slug = v.slug;
	if (usedSlugs.has(slug)) {
		const base = `${v.slug}-${v.category}`;
		slug = base;
		let n = 2;
		while (usedSlugs.has(slug)) slug = `${base}-${n++}`;
	}
	usedSlugs.add(slug);
	uniqueSlugById.set(v.id, slug);
}
console.log(`唯一 slug：${usedSlugs.size} / ${varieties.length}`);

// 统计全站得分并计算稀有度（分位数）
const scored = varieties.map((v) => {
	const uniqueSlug = uniqueSlugById.get(v.id) || v.slug;
	const seed = hashString(uniqueSlug);
	const rng = mulberry32(seed);
	const cat = v.category;
	let score = 0;
	if (['tropical', 'succulent', 'rose', 'houseplant', 'vine'].includes(cat)) score += 1.6;
	if (['fruit-tree', 'nut-tree', 'ornamental-tree', 'shade-tree', 'shrub'].includes(cat)) score += 1.2;
	if (['flower', 'native-wildflower', 'ground-cover', 'grass', 'berry'].includes(cat)) score += 0.6;
	const diff = parseDifficulty(v.growing_difficulty);
	if (diff === 'hard') score += 1.6;
	else if (diff === 'medium') score += 0.55;
	if (v.is_heirloom === 'true') score += 0.25;
	if (v.is_hybrid === 'true') score -= 0.15;
	score += rng() * 1.3;
	return { v, score };
});
const sortedScores = scored.map((s) => s.score).sort((a, b) => a - b);
const q = (p) => sortedScores[Math.floor((sortedScores.length - 1) * p)];
const rarityCuts = { common: q(0.48), uncommon: q(0.78), rare: q(0.95) };
const rarityOf = (score) => {
	if (score <= rarityCuts.common) return 'common';
	if (score <= rarityCuts.uncommon) return 'uncommon';
	if (score <= rarityCuts.rare) return 'rare';
	return 'legendary';
};

const rarityCounts = { common: 0, uncommon: 0, rare: 0, legendary: 0 };

const index = [];
const details = {};

for (const { v, score } of scored) {
	const uniqueSlug = uniqueSlugById.get(v.id) || v.slug;
	const seed = hashString(uniqueSlug);
	const cat = v.category;
	const categoryZh = CATEGORY_ZH[cat] || categoryBySlug.get(cat)?.name || cat;
	const categoryInfo = categoryBySlug.get(cat);
	const scientific = (v.scientific_name || '').replace(/\s+'[^']*'$/g, '');
	const genus = scientific.split(/\s+/)[0] || '';
	const genusZhBase = GENUS_ZH[genus] || categoryZh;
	const genusZh = CATEGORY_GENUS_OVERRIDE[cat] && ['Solanum', 'Lactuca', 'Cucumis', 'Brassica', 'Capsicum', 'Phaseolus', 'Pisum', 'Zea', 'Allium', 'Fragaria', 'Rubus', 'Vaccinium', 'Citrullus', 'Daucus', 'Raphanus'].includes(genus)
		? (cat === 'tomato' ? '番茄' : cat === 'eggplant' ? '茄子' : cat === 'melon' ? '甜瓜' : genusZhBase)
		: genusZhBase;


// 按学名给出更准确的中文常见名（优先于类别/属名）
const SPECIES_ZH_RULES = [
	[/^Solanum lycopersicum/, '番茄'], [/^Solanum melongena/, '茄子'], [/^Solanum tuberosum/, '马铃薯'],
	[/^Capsicum/, '辣椒'], [/^Lactuca sativa/, '生菜'], [/^Cucumis sativus/, '黄瓜'],
	[/^Cucumis melo/, '甜瓜'], [/^Citrullus lanatus/, '西瓜'], [/^Cucurbita/, '南瓜'],
	[/^Allium cepa/, '洋葱'], [/^Allium sativum/, '大蒜'], [/^Allium fistulosum/, '大葱'],
	[/^Allium schoenoprasum/, '细香葱'], [/^Allium tuberosum/, '韭菜'], [/^Allium hollandicum|^Allium giganteum/, '大花葱'],
	[/^Allium ampeloprasum|^Allium porrum/, '韭葱'],
	[/^Brassica oleracea/, '甘蓝'], [/^Brassica rapa/, '白菜'], [/^Brassica napus/, '油菜'],
	[/^Raphanus sativus/, '萝卜'], [/^Daucus carota/, '胡萝卜'], [/^Pastinaca sativa/, '欧防风'],
	[/^Beta vulgaris/, '甜菜'], [/^Spinacia oleracea/, '菠菜'], [/^Cichorium/, '菊苣'],
	[/^Eruca|^Diplotaxis/, '芝麻菜'], [/^Apium graveolens/, '芹菜'], [/^Petroselinum/, '欧芹'],
	[/^Coriandrum sativum/, '香菜'], [/^Anethum graveolens/, '莳萝'], [/^Foeniculum vulgare/, '茴香'],
	[/^Ocimum/, '罗勒'], [/^Mentha/, '薄荷'], [/^Thymus/, '百里香'], [/^Rosmarinus/, '迷迭香'],
	[/^Salvia/, '鼠尾草'], [/^Origanum/, '牛至'], [/^Lavandula/, '薰衣草'], [/^Melissa/, '香蜂草'],
	[/^Helianthus/, '向日葵'], [/^Rosa/, '月季'], [/^Tulipa/, '郁金香'], [/^Lilium/, '百合'],
	[/^Quercus rubra/, '红橡树'], [/^Quercus/, '橡树'], [/^Adenium/, '沙漠玫瑰'],
	[/^Petunia/, '矮牵牛'], [/^Tagetes/, '万寿菊'], [/^Zinnia/, '百日草'], [/^Cosmos/, '波斯菊'],
	[/^Calendula/, '金盏花'], [/^Paeonia/, '芍药'], [/^Hydrangea/, '绣球'], [/^Echinacea/, '松果菊'],
	[/^Rudbeckia/, '黑心菊'], [/^Monstera/, '龟背竹'], [/^Echeveria/, '石莲花'],
	[/^Fragaria/, '草莓'], [/^Rubus/, '树莓'], [/^Vaccinium/, '蓝莓'], [/^Ficus carica/, '无花果'],
	[/^Malus/, '苹果'], [/^Pyrus/, '梨'], [/^Juglans/, '核桃'], [/^Carya/, '山核桃'],
	[/^Castanea/, '栗树'], [/^Corylus/, '榛子'], [/^Musa/, '香蕉'], [/^Mangifera/, '芒果'],
	[/^Persea americana/, '牛油果'], [/^Ananas/, '菠萝'], [/^Carica papaya/, '番木瓜'],
	[/^Hibiscus/, '木槿'], [/^Strelitzia/, '鹤望兰'], [/^Prunus avium|^Prunus cerasus/, '樱桃'],
	[/^Prunus persica/, '桃'], [/^Prunus domestica|^Prunus salicina/, '李'], [/^Prunus armeniaca/, '杏'],
	[/^Phaseolus/, '菜豆'], [/^Pisum/, '豌豆'], [/^Vicia faba/, '蚕豆'], [/^Vigna/, '豇豆'],
	[/^Zea mays/, '玉米'], [/^Lathyrus/, '香豌豆'], [/^Arctium/, '牛蒡'], [/^Lagenaria/, '葫芦'],
	[/^Luffa/, '丝瓜'], [/^Momordica/, '苦瓜'], [/^Amaranthus/, '苋菜'], [/^Basella/, '落葵'],
	[/^Ipomoea batatas/, '红薯'], [/^Ipomoea/, '牵牛'], [/^Pachyrhizus/, '凉薯'], [/^Nelumbo/, '莲藕']
];

function speciesZh(scientific, fallback) {
	for (const [re, zh] of SPECIES_ZH_RULES) {
		if (re.test(scientific)) return zh;
	}
	return fallback;
}

	const totalDays = parseTotalDays(v);
	const germDaysRaw = firstNumber(v.days_to_germination);
	const germDays = Math.min(totalDays * 0.4, Math.max(2, germDaysRaw ?? DEFAULT_GERM_DAYS[cat] ?? 8));
	const sunLevel = parseSun(v.sun_requirement);
	const waterLevel = parseWater(v.water_requirement);
	const difficulty = parseDifficulty(v.growing_difficulty);
	const climate = deriveClimate(v);
	const colorInfo = parseColorInfo(v.color, cat);
	const { arch, sub } = chooseArch(v);
	const heightClass = parseHeightClass(v.plant_height);
	const rarity = rarityOf(score);
	rarityCounts[rarity]++;

	const visual = {
		arch,
		sub,
		seed,
		f: colorInfo.flower,
		a: colorInfo.accent,
		l: colorInfo.leaf,
		d: colorInfo.leafDark,
		h: heightClass,
		role: colorInfo.role,
		climate,
		edible: ROLE_CATEGORIES.fruit.has(cat) || ['root-vegetable', 'brassica', 'lettuce', 'allium', 'microgreen', 'nut-tree'].includes(cat),
		totalDays,
		germFrac: Math.round((germDays / totalDays) * 1000) / 1000
	};

	// 中文名：优先学名常见名，其次属名/类别名
	let nameZh = speciesZh(scientific, genusZh);
	if (!nameZh || nameZh === '混合花卉') nameZh = categoryZh;
	if (cat === 'rose') nameZh = '月季';

	const entry = {
		slug: uniqueSlug,
		name: v.name,
		nameZh,
		genusZh,
		category: cat,
		categoryZh,
		rarity,
		colorLabel: colorInfo.colorLabel,
		visual
	};
	index.push(entry);

	const companions = companionsById.get(v.id) || { beneficial: [], harmful: [] };
	// 伴生植物去重并截断到各 18 条，理由保留原文
	const dedupeCompanions = (arr, limit) => {
		const seen = new Set();
		const out = [];
		for (const c of arr) {
			const key = `${c.nameZh}|${c.name}`;
			if (seen.has(key)) continue;
			seen.add(key);
			out.push(c);
			if (out.length >= limit) break;
		}
		return out;
	};

	const calendar = calendarById.get(v.id) || {};
	const detail = {
		...entry,
		scientificName: scientific,
		description: v.description || '',
		daysToHarvestRaw: v.days_to_harvest || '',
		germDays: Math.round(germDays),
		heightText: v.plant_height || '',
		heightZh: measurementZh(v.plant_height, 'height'),
		spacing: v.plant_spacing || '',
		spacingZh: measurementZh(v.plant_spacing, 'spacing'),
		sunLevel,
		sunZh: SUN_ZH[sunLevel],
		waterLevel,
		waterZh: WATER_ZH[waterLevel],
		difficulty,
		difficultyZh: DIFFICULTY_ZH[difficulty],
		soilType: v.soil_type || '',
		soilZh: translateSoil(v.soil_type),
		soilPh: v.soil_ph || '',
		containerFriendly: v.is_container_friendly === 'true',
		sowingZh: seedLabel(v.sowing_method),
		growingSeasonRaw: v.growing_season || '',
		climateZh: CLIMATE_ZH[climate],
		suitableSeasons: SEASONS_ZH[climate],
		colorRaw: v.color || '',
		sizeRaw: v.size || '',
		shapeRaw: v.shape || '',
		flavor: v.flavor_profile || '',
		culinary: v.culinary_uses || '',
		isHeirloom: v.is_heirloom === 'true',
		isHybrid: v.is_hybrid === 'true',
		zoneMin: Number(v.usda_zone_min) || 4,
		zoneMax: Number(v.usda_zone_max) || 9,
		diseaseResistance: v.disease_resistance || '',
		pestsZh: translateList(v.common_pests, PEST_ZH),
		diseasesZh: translateList(v.common_diseases, DISEASE_ZH),
		companions: {
			beneficial: dedupeCompanions(companions.beneficial, 18),
			harmful: dedupeCompanions(companions.harmful, 12)
		},
		calendar,
		nutrition: nutritionById.get(v.id) || null,
		sources: sourcesById.get(v.id) || [],
		originalUrl: v.url || categoryInfo?.url || 'https://plants.windrivergreens.com'
	};
	details[uniqueSlug] = detail;
}

// 输出排序：按类别顺序与中文名
index.sort((a, b) => {
	const ca = categories.findIndex((c) => c.slug === a.category);
	const cb = categories.findIndex((c) => c.slug === b.category);
	return ca - cb || a.nameZh.localeCompare(b.nameZh, 'zh-Hans-CN') || a.name.localeCompare(b.name);
});

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'species-index.json'), JSON.stringify(index));
fs.writeFileSync(path.join(OUT_DIR, 'species-detail.json'), JSON.stringify(details));

const meta = {
	generatedAt: new Date().toISOString(),
	speciesCount: index.length,
	rarityCounts,
	zones,
	source: {
		name: 'Wind River Greens Plant Variety Database',
		url: 'https://plants.windrivergreens.com',
		license: 'CC BY 4.0',
		attribution: 'Plant variety data from Wind River Greens Plant Database (CC BY 4.0).'
	}
};
fs.writeFileSync(path.join(OUT_DIR, 'db-meta.json'), JSON.stringify(meta));

console.log('稀有度分布：', rarityCounts);
console.log(
	'输出：',
	'index',
	(fs.statSync(path.join(OUT_DIR, 'species-index.json')).size / 1024).toFixed(0) + 'KB',
	'| detail',
	(fs.statSync(path.join(OUT_DIR, 'species-detail.json')).size / 1024).toFixed(0) + 'KB'
);
console.log('示例：', index.slice(0, 3).map((x) => `${x.nameZh}(${x.name}) ${x.rarity} ${x.colorLabel}`).join(' / '));
