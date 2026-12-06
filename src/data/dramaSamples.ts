import { DramaSampleScene } from "../types";
import { computeWordTimings } from "../utils/khmerWordTiming";

function makeTimedLine(params: {
  id: string;
  speakerId: string;
  speakerNameKh: string;
  voiceId: string;
  chineseText: string;
  khmerText: string;
  startSec: number;
  endSec: number;
}) {
  return {
    ...params,
    words: computeWordTimings(
      params.khmerText,
      params.startSec,
      params.endSec - params.startSec
    ),
  };
}

export const CHINESE_DRAMA_SAMPLE_SCENES: DramaSampleScene[] = [
  {
    id: "palace-rain",
    titleKh: "ព្រះនាងក្រោមភ្លៀងនៅរាជវាំង",
    titleZh: "宫廷雨夜重逢",
    genreKh: "រឿងបុរាណរ៉ូមែនទិក",
    durationSec: 20,
    backdropUrl: "/src/assets/images/drama_palace_romance_1796523666446.jpg",
    cast: [
      { id: "prince", nameKh: "ព្រះអង្គម្ចាស់ លីវអាន", gender: "Male", voiceId: "bora" },
      { id: "princess", nameKh: "ព្រះនាង ស៊ូម៉ី", gender: "Female", voiceId: "maly" },
    ],
    lines: [
      makeTimedLine({
        id: "palace-1",
        speakerId: "prince",
        speakerNameKh: "ព្រះអង្គម្ចាស់ លីវអាន",
        voiceId: "bora",
        chineseText: "这么晚了，雨这么大，你怎么一个人站在宫门外？",
        khmerText: "យប់ជ្រៅហើយ ភ្លៀងធ្លាក់ខ្លាំងបែបនេះ ហេតុអ្វីបានជាព្រះនាងឈរនៅខាងក្រៅតែម្នាក់ឯង?",
        startSec: 0.4,
        endSec: 4.8,
      }),
      makeTimedLine({
        id: "palace-2",
        speakerId: "princess",
        speakerNameKh: "ព្រះនាង ស៊ូម៉ី",
        voiceId: "maly",
        chineseText: "我等了你三个时辰，只怕错过把玉佩交还给你。",
        khmerText: "ខ្ញុំបានរង់ចាំទ្រង់អស់បីយាមហើយ ព្រោះខ្លាចបាត់ឱកាសប្រគល់ត្បូងនេះជូនទ្រង់វិញ។",
        startSec: 5.2,
        endSec: 9.8,
      }),
      makeTimedLine({
        id: "palace-3",
        speakerId: "prince",
        speakerNameKh: "ព្រះអង្គម្ចាស់ លីវអាន",
        voiceId: "bora",
        chineseText: "傻瓜，比起一块玉佩，我更怕你受了风寒。",
        khmerText: "មនុស្សល្ងង់អើយ! បើប្រៀបនឹងត្បូងមួយដុំនេះ បងបារម្ភខ្លាចអូនត្រូវទឹកភ្លៀងឈឺជាង។",
        startSec: 10.3,
        endSec: 14.8,
      }),
      makeTimedLine({
        id: "palace-4",
        speakerId: "princess",
        speakerNameKh: "ព្រះនាង ស៊ូម៉ី",
        voiceId: "maly",
        chineseText: "只要你平安回来，这点风雨又算得了什么。",
        khmerText: "ឱ្យតែទ្រង់ត្រឡប់មកវិញដោយសុវត្ថិភាព ភ្លៀងផ្គរត្រឹមប៉ុណ្ណឹងមិនមែនជាបញ្ហាឡើយ។",
        startSec: 15.2,
        endSec: 19.6,
      }),
    ],
  },
  {
    id: "wuxia-bamboo",
    titleKh: "ការប្រកួតគុនដាវក្នុងព្រៃឫស្សី",
    titleZh: "竹林剑道对决",
    genreKh: "រឿងគុននិយមបុរាណ",
    durationSec: 20,
    backdropUrl: "/src/assets/images/drama_wuxia_bamboo_1796523666396.jpg",
    cast: [
      { id: "master", nameKh: "លោកគ្រូគុន ប៉ៃឈីង", gender: "Male", voiceId: "sophon" },
      { id: "hero", nameKh: "យុវជន លីនហ្វុង", gender: "Male", voiceId: "dara" },
    ],
    lines: [
      makeTimedLine({
        id: "wuxia-1",
        speakerId: "master",
        speakerNameKh: "លោកគ្រូគុន ប៉ៃឈីង",
        voiceId: "sophon",
        chineseText: "你的剑气虽快，但心不够静，出招自然有破绽。",
        khmerText: "ក្បាច់ដាវរបស់ឯងលឿនមែន តែចិត្តនៅមិនទាន់ស្ងប់ ទើបមានចន្លោះប្រហោង។",
        startSec: 0.4,
        endSec: 4.9,
      }),
      makeTimedLine({
        id: "wuxia-2",
        speakerId: "hero",
        speakerNameKh: "យុវជន លីនហ្វុង",
        voiceId: "dara",
        chineseText: "请前辈指教！晚辈练剑十年，今日只想求一个公道。",
        khmerText: "សូមលោកគ្រូមេត្តាចង្អុលបង្ហាញ! ខ្ញុំហាត់ដាវដប់ឆ្នាំ ថ្ងៃនេះមកសុំភាពយុត្តិធម៌។",
        startSec: 5.3,
        endSec: 10.0,
      }),
      makeTimedLine({
        id: "wuxia-3",
        speakerId: "master",
        speakerNameKh: "លោកគ្រូគុន ប៉ៃឈីង",
        voiceId: "sophon",
        chineseText: "真正的武林高手，不是为了胜负，而是为了守护百姓。",
        khmerText: "អ្នកកំពូលគុនពិតប្រាកដ មិនមែនប្រយុទ្ធដើម្បីឈ្នះចាញ់ទេ គឺដើម្បីការពារប្រជារាស្ត្រ។",
        startSec: 10.5,
        endSec: 15.2,
      }),
      makeTimedLine({
        id: "wuxia-4",
        speakerId: "hero",
        speakerNameKh: "យុវជន លីនហ្វុង",
        voiceId: "dara",
        chineseText: "弟子明白了，这一剑，我将铭记前辈的教诲。",
        khmerText: "សិស្សយល់ហើយ! មួយដាវនេះ ខ្ញុំនឹងចងចាំពាក្យប្រៀនប្រដៅរបស់លោកគ្រូជារៀងរហូត។",
        startSec: 15.6,
        endSec: 19.7,
      }),
    ],
  },
  {
    id: "modern-shanghai",
    titleKh: "ការសន្យានៅលើយប់ទីក្រុងសៀងហៃ",
    titleZh: "外滩天台的约定",
    genreKh: "រឿងស្នេហាសម័យទំនើប",
    durationSec: 20,
    backdropUrl: "/src/assets/images/drama_modern_shanghai_1796523666715.jpg",
    cast: [
      { id: "sujing", nameKh: "ស៊ូជីង", gender: "Female", voiceId: "nita" },
      { id: "zhouhan", nameKh: "ចូវហាន", gender: "Male", voiceId: "chanda" },
    ],
    lines: [
      makeTimedLine({
        id: "modern-1",
        speakerId: "sujing",
        speakerNameKh: "ស៊ូជីង",
        voiceId: "nita",
        chineseText: "你明天就要去北京出差了，今晚怎么还有空约我喝咖啡？",
        khmerText: "ស្អែកបងត្រូវចេញទៅបេសកកម្មនៅប៉េកាំងហើយ ហេតុអ្វីយប់នេះនៅឆ្លៀតណាត់អូនផឹកកាហ្វេទៀត?",
        startSec: 0.4,
        endSec: 5.0,
      }),
      makeTimedLine({
        id: "modern-2",
        speakerId: "zhouhan",
        speakerNameKh: "ចូវហាន",
        voiceId: "chanda",
        chineseText: "因为有些话，如果今晚不说，我怕又要等半年。",
        khmerText: "ព្រោះមានពាក្យខ្លះ បើយប់នេះបងមិនបាននិយាយទេ បងខ្លាចត្រូវរង់ចាំកន្លះឆ្នាំទៀត។",
        startSec: 5.4,
        endSec: 9.8,
      }),
      makeTimedLine({
        id: "modern-3",
        speakerId: "sujing",
        speakerNameKh: "ស៊ូជីង",
        voiceId: "nita",
        chineseText: "那你快说吧，外滩的风这么大，咖啡都要凉了。",
        khmerText: "អ៊ីចឹងបងប្រញាប់និយាយមក ខ្យល់បក់ខ្លាំងណាស់ កាហ្វេជិតត្រជាក់អស់ហើយ។",
        startSec: 10.3,
        endSec: 14.6,
      }),
      makeTimedLine({
        id: "modern-4",
        speakerId: "zhouhan",
        speakerNameKh: "ចូវហាន",
        voiceId: "chanda",
        chineseText: "等我这个项目结束，我们一起留在这座城市重新开始吧。",
        khmerText: "ពេលគម្រោងនេះចប់ ពួកយើងនៅទីក្រុងនេះជាមួយគ្នា ហើយចាប់ផ្តើមជីវិតថ្មីណាអូន។",
        startSec: 15.0,
        endSec: 19.6,
      }),
    ],
  },
];
