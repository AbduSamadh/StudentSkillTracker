export const GIRLS = ["Hamda","Mariam","Noor","Aisha","Layla","Sara","Fatima","Zainab","Priya","Ananya","Emily","Sophie","Hana","Reem","Maitha","Shamma","Isabella","Olivia","Amira","Yasmin","Leen","Dana","Ishita","Chloe","Grace","Mira","Salma","Rania","Nadia","Elif"];
export const BOYS = ["Yousef","Aarav","Omar","Saeed","Khalid","Ahmed","Rashid","Hamdan","Zayed","Ali","Arjun","Rohan","Vihaan","James","Oliver","Lucas","Adam","Ibrahim","Faisal","Mohammed","Ethan","Noah","Karim","Tariq","Hassan","Daniel","Leo","Mateo","Kabir","Sami"];
export const FAMILIES = ["Al Falasi","Al Mansoori","Al Suwaidi","Al Mazrouei","Al Nuaimi","Al Ketbi","Al Shamsi","Al Hashimi","Khan","Sharma","Patel","Nair","Iyer","Haddad","Khoury","Saleh","Rahman","Hussain","Smith","Taylor","Brown","Wilson","Fernandes","D'Souza","Ozturk","Kaya","Mensah","Okafor","Ali","Hassan","Qureshi","Siddiqui","Abdullah","Bakr","Farouk","Lopez","Garcia","Rossi","Novak","Chen"];

/** Names that belong to the fixed cast, so the random pool never reuses them. */
export const CAST = new Set(["Hamda","Saeed","Yousef","Aarav","Rohan","Leen","Sara","Daniel","Priya","Omar","Mariam"]);

export const AR_GIVEN: Record<string, string> = {
  Hamda: "حمدة", Mariam: "مريم", Noor: "نور", Aisha: "عائشة", Layla: "ليلى", Sara: "سارة", Fatima: "فاطمة", Zainab: "زينب", Hana: "هناء", Reem: "ريم", Maitha: "ميثاء", Shamma: "شمّا", Amira: "أميرة", Yasmin: "ياسمين", Leen: "لين", Dana: "دانة", Salma: "سلمى", Rania: "رانيا", Nadia: "ناديا", Mira: "ميرا",
  Yousef: "يوسف", Omar: "عمر", Saeed: "سعيد", Khalid: "خالد", Ahmed: "أحمد", Rashid: "راشد", Hamdan: "حمدان", Zayed: "زايد", Ali: "علي", Ibrahim: "إبراهيم", Faisal: "فيصل", Mohammed: "محمد", Karim: "كريم", Tariq: "طارق", Hassan: "حسن", Sami: "سامي", Adam: "آدم",
};
export const AR_FAMILY: Record<string, string> = {
  "Al Falasi": "الفلاسي", "Al Mansoori": "المنصوري", "Al Suwaidi": "السويدي", "Al Mazrouei": "المزروعي", "Al Nuaimi": "النعيمي", "Al Ketbi": "الكتبي", "Al Shamsi": "الشامسي", "Al Hashimi": "الهاشمي",
  Khoury: "خوري", Saleh: "صالح", Haddad: "حداد", Rahman: "رحمن", Hussain: "حسين", Ali: "علي", Hassan: "حسن", Abdullah: "عبدالله", Bakr: "بكر", Farouk: "فاروق", Khan: "خان", Siddiqui: "صديقي", Qureshi: "قريشي",
};
export const ARAB_FAMILIES = ["Al Falasi","Al Mansoori","Al Suwaidi","Al Mazrouei","Al Nuaimi","Al Ketbi","Al Shamsi","Al Hashimi","Khoury","Saleh","Haddad","Hussain","Ali","Hassan","Abdullah","Bakr","Farouk"];
export const ARAB_GIRLS = ["Noor","Aisha","Layla","Fatima","Zainab","Hana","Reem","Maitha","Shamma","Amira","Yasmin","Dana","Salma","Rania","Nadia","Mira"];
export const ARAB_BOYS = ["Khalid","Ahmed","Rashid","Hamdan","Zayed","Ali","Ibrahim","Faisal","Mohammed","Karim","Tariq","Hassan","Sami","Adam"];
export const OTHER_GIRLS = GIRLS.filter((n) => !AR_GIVEN[n] && !CAST.has(n));
export const OTHER_BOYS = BOYS.filter((n) => !AR_GIVEN[n] && !CAST.has(n));
export const OTHER_FAMILIES = FAMILIES.filter((f) => !ARAB_FAMILIES.includes(f));

export const arName = (given: string, family: string): string | undefined => (AR_GIVEN[given] && AR_FAMILY[family] ? `${AR_GIVEN[given]} ${AR_FAMILY[family]}` : undefined);
