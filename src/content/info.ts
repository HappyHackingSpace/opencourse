/**
 * Information pages. The rules mirror the requirements doc and the defaults the system enforces.
 * The KVKK notice and the trainee terms are drafts: the municipality's legal unit must review them
 * before go-live. Kurdish texts need native-speaker review. `{org}` is the organisation's name for
 * the page's language; read pages through getInfo so it is filled in.
 */
import type { Locale } from "@/i18n/config";

export type InfoPage = {
  title: string;
  lead?: string;
  sections: { heading?: string; body: string[] }[];
};

export const INFO_SLUGS = ["faq", "terms", "eligibility", "privacy", "contact"] as const;
export type InfoSlug = (typeof INFO_SLUGS)[number];

const tr: Record<InfoSlug, InfoPage> = {
  faq: {
    title: "Sık sorulan sorular",
    sections: [
      { heading: "Kurslar ücretli mi?", body: ["Hayır. {org} tarafından bu sitede açılan tüm kurslar ücretsizdir."] },
      { heading: "Başvuru için üye olmam gerekiyor mu?", body: ["Hayır. TC kimlik numaranız, doğum tarihiniz ve cep telefonunuza gelen SMS koduyla başvurursunuz."] },
      { heading: "Kaç kursa başvurabilirim?", body: ["Bir dönemde en fazla 2 kursa başvurabilirsiniz. Aynı kursun yalnız bir grubuna başvurulabilir ve saatleri çakışan iki gruba kayıt olunamaz."] },
      { heading: "Yaşım nasıl hesaplanıyor?", body: ["Yaş, dönemin ilk ders gününe göre hesaplanır. Kurs listesinde yaşınızı yazarsanız yalnız size uygun gruplar görünür."] },
      { heading: "Başvurudan sonra ne olur?", body: ["Grupta yer varsa size SMS ile kesin kayıt daveti gelir. 48 saat içinde kimliğinizle merkeze gelip kesin kaydınızı yaptırırsınız. Gelmezseniz yer sıradaki yedeğe geçer.", "Grup doluysa yedek listeye sırayla yazılırsınız; yer açılınca SMS ile haber verilir."] },
      { heading: "Kura nedir?", body: ["Bazı gruplarda yerleştirme kura ile yapılır. Başvurular kapanınca kura bir kez çekilir; kurada çıkanlar davet edilir, diğerleri kura sırasıyla yedek olur. Bu gruplarda erken başvurmak öncelik sağlamaz."] },
      { heading: "Çocuğum için nasıl başvururum?", body: ["Başvuru formuna çocuğun bilgilerini girin. 18 yaşından küçükler için veli adı, yakınlığı ve telefonu istenir; SMS kodu veliye gider. Aynı telefonla birden fazla çocuk için başvurabilirsiniz."] },
      { heading: "TC kimlik numaram yok, ne yapmalıyım?", body: ["Yabancı uyruklu ya da TC kimlik numarası olmayan kişiler merkezlerimize gelerek başvurabilir; kayıt personelimiz masadan kaydınızı yapar."] },
      { heading: "Başvurumu nasıl iptal ederim?", body: ["Başvurularım sayfasından TC kimlik numaranız ve SMS koduyla giriş yapıp iptal edebilirsiniz. Yeriniz sıradaki kişiye geçer."] },
      { heading: "Belediye sınırları içinde oturmak şart mı?", body: ["Hayır. Mahalle bilgisi yalnız raporlama için istenir."] },
    ],
  },
  terms: {
    title: "Kursiyer şartnamesi",
    sections: [
      { body: ["Bu şartname {org} kurslarına katılan herkes için geçerlidir. Kesin kayıt yaptıran kursiyer bu şartları kabul etmiş sayılır."] },
      { heading: "Devam", body: ["Her kursun devamsızlık sınırı vardır. Sınıra yaklaşıldığında kursiyere ya da veliye SMS ile bilgi verilir. Sınırı aşan kursiyerin kaydı müdürlük kararıyla silinebilir ve yeri yedek listeye açılabilir."] },
      { heading: "Davranış", body: ["Kursiyerler eğitmenlere, diğer kursiyerlere ve merkez çalışanlarına saygılı davranır. Merkezin araç ve gereçleri özenle kullanılır."] },
      { heading: "Değişiklikler", body: ["Ders gün ve saatlerinde değişiklik olursa kursiyerlere SMS ile bildirilir."] },
      { heading: "Belge", body: ["Kursu devam şartını sağlayarak tamamlayan kursiyere QR kodlu katılım belgesi verilir. Belgenin geçerliliği bu sitede doğrulanabilir."] },
    ],
  },
  eligibility: {
    title: "Başvuru ve kayıt şartları",
    sections: [
      { heading: "Başvuru", body: ["Başvurular yalnız dönemin başvuru tarihleri arasında alınır.", "Başvuruda ad, soyad, TC kimlik numarası ve doğum tarihi nüfus kaydıyla aynı olmalıdır.", "Grubun yaş aralığı, cinsiyet ve varsa öğrenim şartı denetlenir. Uymayan başvuru alınmaz; sistem size uygun grupları önerir."] },
      { heading: "Sınırlar", body: ["Bir kişi bir dönemde en fazla 2 kursa başvurabilir.", "Aynı kursun yalnız bir grubuna başvurulabilir.", "Saatleri çakışan iki gruba kayıt olunamaz."] },
      { heading: "Yerleştirme", body: ["Sıra ile yerleştirilen gruplarda kontenjan dolana kadar başvuranlar asil olur, sonrakiler yedek listeye sırayla girer.", "Kura ile yerleştirilen gruplarda kura, başvurular kapandıktan sonra bir kez çekilir."] },
      { heading: "Kesin kayıt", body: ["Asil olan kişiye SMS ile davet gider. Davet edilen kişi 48 saat içinde kimliğiyle merkeze gelir ve kesin kaydı yapılır. 18 yaşından küçüklerin kesin kaydına veli de gelir.", "Süresi içinde gelinmezse başvuru düşer ve yer sıradaki yedeğe geçer."] },
      { heading: "Spor kursları", body: ["Spor kurslarında spor yapmaya engel bir sağlık durumu olmadığı beyan edilir."] },
    ],
  },
  privacy: {
    title: "KVKK aydınlatma metni",
    sections: [
      { heading: "Veri sorumlusu", body: ["6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında veri sorumlusu: {org}."] },
      { heading: "İşlenen veriler", body: ["Kimlik (TC kimlik numarası, ad, soyad, doğum tarihi, cinsiyet), iletişim (cep telefonu, isteğe bağlı e-posta ve adres, mahalle), 18 yaş altı başvurularda veli bilgileri, kurs başvuru, kayıt, yoklama ve belge bilgileri, verdiğiniz izinler ve bunların tarihleri."] },
      { heading: "Amaç", body: ["Kurs başvurularının alınması ve değerlendirilmesi, kontenjan ve yedek listenin yönetilmesi, kesin kayıt, yoklama, katılım belgesi düzenlenmesi, başvurunuzla ilgili SMS bildirimleri ve istatistiksel raporlama."] },
      { heading: "Hukuki sebep", body: ["Belediyenin kanunlarda öngörülen görevlerini yerine getirmesi (KVKK m. 5/2-ç, 5/2-e). Fotoğraf ve video kullanımı ile duyuru SMS'leri yalnız açık rızanızla yapılır ve dilediğiniz zaman geri alınabilir."] },
      { heading: "Aktarım ve saklama", body: ["Verileriniz belediyenin kontrolündeki yurt içi sunucularda tutulur ve yurt dışına aktarılmaz. SMS gönderimi için yalnız telefon numaranız ve mesaj metni belediyenin anlaşmalı SMS hizmet sağlayıcısına iletilir. Veriler mevzuattaki süreler ve belediyenin saklama politikası boyunca saklanır, sonra silinir ya da anonim hale getirilir."] },
      { heading: "Haklarınız", body: ["KVKK'nın 11. maddesi uyarınca verilerinize erişme, düzeltilmesini ya da silinmesini isteme ve itiraz etme haklarınız vardır. Başvurularınızı yazılı olarak {org} adresine iletebilirsiniz."] },
    ],
  },
  contact: {
    title: "İletişim",
    sections: [
      { body: ["Kurslar hakkındaki sorularınız için kursun yapıldığı merkezi arayabilir ya da merkeze gelebilirsiniz. Merkezlerin adres ve telefonları Merkezler sayfasındadır.", "Başvurunuzla ilgili işlemler için Başvurularım sayfasını kullanabilirsiniz."] },
    ],
  },
};

const kmr: Record<InfoSlug, InfoPage> = {
  faq: {
    title: "Pirsên pir tên pirsîn",
    sections: [
      { heading: "Kurs bi pere ne?", body: ["Na. Hemû kursên {org} yên li ser vê malperê belaş in."] },
      { heading: "Ji bo serlêdanê divê ez endam bibim?", body: ["Na. Hûn bi hejmara nasnameya TC, dîroka jidayikbûnê û koda SMSê ya ku tê telefona we serlêdan dikin."] },
      { heading: "Ez dikarim serî li çend kursan bidim?", body: ["Di demsalekê de herî zêde 2 kurs. Ji heman kursê tenê serî li komekê tê dayîn û nabe ku hûn li du komên ku demjimêrên wan li hev dikevin qeyd bibin."] },
      { heading: "Temenê min çawa tê hesabkirin?", body: ["Temen li gorî roja dersa yekem a demsalê tê hesabkirin. Heke hûn temenê xwe di lîsteya kursan de binivîsin, tenê komên guncaw xuya dibin."] },
      { heading: "Piştî serlêdanê çi dibe?", body: ["Heke cih hebe, bi SMSê vexwendina qeyda dawî tê. Di nav 48 saetan de bi nasnameya xwe werin navendê. Heke hûn neyên, cih derbasî kesê din ê di lîsteya bendê de dibe.", "Heke kom tije be, hûn bi rêzê dikevin lîsteya bendê; dema cih vebe bi SMSê tê ragihandin."] },
      { heading: "Pişk çi ye?", body: ["Li hin koman cihgirtin bi pişkê ye. Dema serlêdan bi dawî dibin, pişk carekê tê kişandin. Li van koman zû serlêdan pêşîniyê nade."] },
      { heading: "Ez çawa ji bo zaroka xwe serî didim?", body: ["Agahiyên zarokê binivîsin. Ji bo yên di bin 18 saliyê de nav, nêzîkahî û telefona dê an bav tê xwestin; koda SMSê diçe dê an bav. Bi heman telefonê hûn dikarin ji bo çend zarokan serî bidin."] },
      { heading: "Hejmara min a nasnameya TC tune, ez çi bikim?", body: ["Kesên bê hejmara nasnameya TC dikarin werin navendên me; karmendên me qeyda we li ser maseyê dikin."] },
      { heading: "Ez çawa serlêdana xwe betal dikim?", body: ["Ji rûpela Serlêdanên min bi hejmara nasnameyê û koda SMSê têkevin û betal bikin. Cihê we derbasî kesê din dibe."] },
      { heading: "Divê ez di nav sînorên şaredariyê de bijîm?", body: ["Na. Agahiya taxê tenê ji bo raporan tê xwestin."] },
    ],
  },
  terms: {
    title: "Şertnameya beşdaran",
    sections: [
      { body: ["Ev şertname ji bo hemû beşdarên kursên {org} derbasdar e. Beşdarê ku qeyda dawî kiriye van şertan qebûl kiriye."] },
      { heading: "Berdewamî", body: ["Her kurs sînorekî nehatinê heye. Dema nêzîkî sînor dibe, bi SMSê agahî tê dayîn. Qeyda kesê ku sînor derbas dike bi biryara midûriyetê dikare were jêbirin."] },
      { heading: "Tevger", body: ["Beşdar bi rêz li hember mamoste, beşdarên din û karmendan tevdigerin. Amûrên navendê bi baldarî tên bikaranîn."] },
      { heading: "Guhertin", body: ["Heke roj an demjimêra dersan biguhere, bi SMSê tê ragihandin."] },
      { heading: "Belge", body: ["Ji bo kesê ku kursê bi berdewamî temam dike belgeya beşdariyê ya bi koda QR tê dayîn."] },
    ],
  },
  eligibility: {
    title: "Şertên serlêdan û qeydê",
    sections: [
      { heading: "Serlêdan", body: ["Serlêdan tenê di navbera dîrokên serlêdanê yên demsalê de tên wergirtin.", "Nav, paşnav, hejmara nasnameya TC û dîroka jidayikbûnê divê wek qeyda nifûsê bin.", "Temen, zayend û heke hebe şertê perwerdeyê tên kontrolkirin. Serlêdana ne guncaw nayê wergirtin; sîstem komên guncaw pêşniyar dike."] },
      { heading: "Sînor", body: ["Di demsalekê de herî zêde 2 kurs.", "Ji heman kursê tenê komek.", "Du komên ku demjimêrên wan li hev dikevin nabin."] },
      { heading: "Cihgirtin", body: ["Li komên bi rêzê, heta kontenjan tije dibe serlêder asîl in, yên din dikevin lîsteya bendê.", "Li komên bi pişkê, pişk piştî girtina serlêdanan carekê tê kişandin."] },
      { heading: "Qeyda dawî", body: ["Ji kesê asîl re bi SMSê vexwendin tê. Di nav 48 saetan de bi nasnameyê werin navendê. Ji bo yên di bin 18 saliyê de dê an bav jî tê.", "Heke di wextê de neyên, cih derbasî kesê din dibe."] },
      { heading: "Kursên werzîşê", body: ["Tê beyankirin ku rewşeke tenduristiyê ya ku rê li ber werzîşê digire tune ye."] },
    ],
  },
  privacy: {
    title: "Nivîsa ronîkirinê ya KVKK",
    sections: [
      { heading: "Berpirsê daneyan", body: ["Li gorî Qanûna Parastina Daneyên Kesane ya bi hejmara 6698, berpirsê daneyan {org} ye."] },
      { heading: "Daneyên tên bikaranîn", body: ["Nasname (hejmara TC, nav, paşnav, dîroka jidayikbûnê, zayend), têkilî (telefon, e-name û navnîşan bi dilê xwe, tax), ji bo yên di bin 18 saliyê de agahiyên dê an bav, serlêdan, qeyd, amadebûn û belge, destûrên we û dîrokên wan."] },
      { heading: "Armanc", body: ["Wergirtin û nirxandina serlêdanan, birêvebirina kontenjan û lîsteya bendê, qeyda dawî, amadebûn, belgeya beşdariyê, SMSên derbarê serlêdana we de û raporên îstatîstîkî."] },
      { heading: "Sedema hiqûqî", body: ["Pêkanîna erkên şaredariyê yên di qanûnan de. Wêne û vîdyo û SMSên ragihandinê tenê bi destûra we ya eşkere ne û hûn dikarin her dem paşve bigirin."] },
      { heading: "Veguhestin û parastin", body: ["Daneyên we li ser serverên di nav welêt de yên di bin kontrola şaredariyê de tên parastin û nayên derveyî welêt. Ji bo SMSê tenê hejmara telefonê û nivîsa peyamê ji pêşkêşkarê SMSê re tê şandin."] },
      { heading: "Mafên we", body: ["Li gorî xala 11an a KVKKê mafê we heye ku hûn bigihîjin daneyên xwe, rastkirin an jêbirinê bixwazin û îtiraz bikin."] },
    ],
  },
  contact: {
    title: "Têkilî",
    sections: [
      { body: ["Ji bo pirsên derbarê kursan de hûn dikarin li navenda kursê bigerin an werin navendê. Navnîşan û telefonên navendan li rûpela Navendan in.", "Ji bo karên serlêdanê rûpela Serlêdanên min bikar bînin."] },
    ],
  },
};

const zza: Record<InfoSlug, InfoPage> = {
  faq: {
    title: "Persê ke zaf yenê persayış",
    sections: [
      { heading: "Kursî bı pere yê?", body: ["Nê. Kursê {org} yê na sita ser de pêro bê pere yê."] },
      { heading: "Seba mıracaetî gerek ez bıbî endam?", body: ["Nê. Şıma bı numreya nasnameyê TC, tarixê bıyayışî û kodê SMSî mıracaet kenê."] },
      { heading: "Ez şena çend kursan rê mıracaet bıkerî?", body: ["Yew demsal de tewr zaf 2 kursî. Kursê do ra tena yew grube rê mıracaet beno; di grubê ke saetê înan yewbînan ser de yenê, nêbenê."] },
      { heading: "Serrê mı senî yeno hesabkerdış?", body: ["Serr gore roja dersa verêne ya demsalî yeno hesabkerdış."] },
      { heading: "Mıracaet ra dıma çı beno?", body: ["Eke ca esto, SMS ra dewetê qeydê peyênî yena. 48 saetan de bı nasnameyê xo bêrê merkez. Eke nêrê, ca şino yedekê bînî rê.", "Eke grube pırr a, şıma bı rêze kewenê lista yedekan; ca ke abiya SMS ra xeber dîyeno."] },
      { heading: "Kura çı ya?", body: ["Tayê grubanê de ca bı kura yeno dayış. Mıracaetî ke qediyayî, kura yew rey anciyena. Na gruban de mıracaetê verênî verêniye nêdano."] },
      { heading: "Seba domanê xo senî mıracaet bıkerî?", body: ["Malumatê domanî bınusnê. Seba ê ke 18 serrî ra qıckek ê, name, nêzdîyey û telefonê wayîrî yeno waştış; kodê SMSî şino wayîrî. Yew telefon ra şıma şenê seba çend domanan mıracaet bıkerê."] },
      { heading: "Numreya mı ya nasnameyê TC çıniya, ez çı bıkerî?", body: ["Kesê ke numreya înan çıniya, şenê bêrê merkezanê ma; personelê ma qeydê şıma maseyî ser o keno."] },
      { heading: "Mıracaetê xo senî betal bıkerî?", body: ["Pela Mıracaetê mı ra bı numreya nasnameyê û kodê SMSî dekewê û betal bıkerê."] },
      { heading: "Gerek ez sînoranê şaredarîye de bıcıwîyî?", body: ["Nê. Malumatê taxe tena seba raporan yeno waştış."] },
    ],
  },
  terms: {
    title: "Şertnameya beşdaran",
    sections: [
      { body: ["Na şertname seba hemî beşdaranê kursanê {org} ya. Beşdarê ke qeydê peyênî kerdo, nê şertan qebul kerdo."] },
      { heading: "Dewam", body: ["Her kursî rê yew sinorê nêameyîşî esto. Sinor ke nêzdî bi, SMS ra xeber dîyeno."] },
      { heading: "Hereket", body: ["Beşdarî hemverê mamosteyan, beşdaranê bînan û karkeran de bı hurmet hereket kenê."] },
      { heading: "Vurnayîş", body: ["Eke roj yan saetê dersan bıvurîyê, SMS ra xeber dîyeno."] },
      { heading: "Belge", body: ["Kesê ke kurse bı dewam qedêna, belgeya beşdarîye ya bı kodê QR gêno."] },
    ],
  },
  eligibility: {
    title: "Şertê mıracaet û qeydî",
    sections: [
      { heading: "Mıracaet", body: ["Mıracaetî tena tarixanê mıracaetê demsalî miyan de yenê girewtış.", "Name, peyname, numreya TC û tarixê bıyayışî gerek sey qeydê nıfusî bê.", "Serr, cinsîyet û eke esto şertê perwerdeyî yenê kontrolkerdış."] },
      { heading: "Sinorî", body: ["Yew demsal de tewr zaf 2 kursî.", "Kursê do ra tena yew grube.", "Di grubê ke saetê înan yewbînan ser de yenê, nêbenê."] },
      { heading: "Ca dayış", body: ["Grubanê bı rêze de heta ke kontenjan pırr beno mıracaetkarî asîl ê, ê bînî kewenê lista yedekan.", "Grubanê bı kura de kura mıracaetî ke qediyayî yew rey anciyena."] },
      { heading: "Qeydo peyên", body: ["Kesê asîlî rê SMS ra dewet şina. 48 saetan de bı nasnameyî bêrê merkez.", "Eke wextî de nêrê, ca şino yedekê bînî rê."] },
      { heading: "Kursê sporî", body: ["Yeno beyankerdış ke yew halê weşîye yo ke sporî rê manîye beno çıniyo."] },
    ],
  },
  privacy: {
    title: "Nuşteyê roşnkerdışî yê KVKK",
    sections: [
      { heading: "Berpırsîyarê daneyan", body: ["Gore Qanûnê 6698ıne yê Pawıtışê Daneyanê Şexsîyan, berpırsîyarê daneyan {org} ya."] },
      { heading: "Daneyê ke yenê xebıtnayış", body: ["Nasname (numreya TC, name, peyname, tarixê bıyayışî, cinsîyet), têkilî (telefon, e-posta û adres bı waştışê şıma, taxe), seba ê ke 18 serrî ra qıckek ê malumatê wayîrî, mıracaet, qeyd, amadebîyayış û belge, îznê şıma."] },
      { heading: "Armanc", body: ["Girewtış û nırxnayışê mıracaetan, îdareyê kontenjan û lista yedekan, qeydo peyên, amadebîyayış, belgeya beşdarîye, SMSê mıracaetî û raporê îstatîstîkî."] },
      { heading: "Sebebo huqûqî", body: ["Wezîfeyê şaredarîye yê ke qanûnan de yê. Resım û video û SMSê xeberan tena bı îznê şıma yo eşkera yê."] },
      { heading: "Neql û pawıtış", body: ["Daneyê şıma welatî miyan de, serveranê bın kontrolê şaredarîye de yenê pawıtış û teber nêşınê. Seba SMSî tena numreya telefonî û nuşteyê mesajî şirketê SMSî rê şiyeno."] },
      { heading: "Heqê şıma", body: ["Gore maddeyê 11. yê KVKK, şıma heqdar ê ke daneyanê xo bıvînê, rastkerdış yan esternayış bıwazê û îtîraz bıkerê."] },
    ],
  },
  contact: {
    title: "Têkilî",
    sections: [
      { body: ["Seba persanê kursan şıma şenê merkezê kursî bıcıgêrê yan bêrê merkez. Adres û telefonê merkezan pela Merkezan de yê.", "Seba karanê mıracaetî pela Mıracaetê mı bıxebıtnê."] },
    ],
  },
};

export const INFO: Record<Locale, Record<InfoSlug, InfoPage>> = { tr, kmr, zza };
export const isInfoSlug = (s: string): s is InfoSlug => (INFO_SLUGS as readonly string[]).includes(s);
