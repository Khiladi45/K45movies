// Channels of the TV layout. Every one is streamed live, free and around the
// clock (or nearly) by its broadcaster on the broadcaster's own YouTube
// channel; `id` is that channel. Kids channels are left out: YouTube does not
// offer videos made for kids to other apps.

export type TvGenre =
  | "tamil" | "hindi" | "india" | "telugu" | "malayalam" | "kannada" | "regional"
  | "business" | "world" | "sports" | "fun" | "music" | "nature" | "space";

export type TvChannel = {
  id: string;
  name: string;
  genre: TvGenre;
  language: string;
  logo: string;
};

export const GENRES: { key: TvGenre; label: string }[] = [
  { key: "tamil", label: "Tamil" },
  { key: "hindi", label: "Hindi" },
  { key: "india", label: "India in English" },
  { key: "telugu", label: "Telugu" },
  { key: "malayalam", label: "Malayalam" },
  { key: "kannada", label: "Kannada" },
  { key: "regional", label: "Marathi, Bengali & Punjabi" },
  { key: "business", label: "Business" },
  { key: "world", label: "World News" },
  { key: "sports", label: "Sports" },
  { key: "fun", label: "Entertainment" },
  { key: "music", label: "Music & Calm" },
  { key: "nature", label: "Nature & Live Cams" },
  { key: "space", label: "Space" },
];

export const CHANNELS: TvChannel[] = [
  { id: "UC-JFyL0zDFOsPMpuWu39rPA", name: "Thanthi TV", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/lyUdWpaVvOJQgjI0dfBW29q0PBAFSltmwNX73AYrsbBRt7gFzaALiFzxRYqRWcjhDdQiOSXCog" },
  { id: "UC8Z-VjXBtDJTvq6aqkIskPg", name: "Polimer News", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/ytc/AIdro_lsZg5AuszjSq2zyrai2A2B7xUF_e24UZLtXgm5NuK3i1nS" },
  { id: "UCYlh4lH762HvHt6mmiecyWQ", name: "Sun News", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/gZqcaonTurPn4M_9uJYdcWPaS5u2fWar8jbDjgjhPWLkmZMi5uLVLimk8QgmOeQTWZxMf28RcA" },
  { id: "UCat88i6_rELqI_prwvjspRA", name: "News18 Tamil Nadu", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/wrLMDJVxwbLw_lvrFp16aTKGmRLZdXNrrT0xF9mgljCnZBYK5uJX3fu0TJ2U7EmIx8BP3P8wsQ" },
  { id: "UCGyZswzm4G-wEfRQHgMSAuw", name: "News7 Tamil", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/ytc/AIdro_mBbli8A0yvLlMmketEE-Mftk1c05S4Zhh_urW83cQcz7M" },
  { id: "UCtbo6_eDG7zEtaOtcSltJkA", name: "News Tamil 24x7", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/X2uO0_Bis8CH3IVH2Wa3HZTbR2ilArRjhzDTZQNn11oG9WdIqxFJ275CtF2hRZCmikWdHyv-qA" },
  { id: "UCcVF2Fth-qEA4T1Lhn3CgKg", name: "Kalaignar News", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/N2g7GfqwDtnmPN0obgwrMmnjb7LSIEn95o1DoDdKw4BHT2QVUkXz0SuTstu6-0hCnrREfkOm" },
  { id: "UCOP4Gbw-T1ofcW8vyL89ZDw", name: "Jaya Plus", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/2b-l4oKu5LUXuqg5Tm9aqpuo2uegJyWF91hwBfbNKCloQBCnXTs0B24UdF6v4JE4Qw4AErt2Qnk" },
  { id: "UC2ziCMHFPWkFHjocUMXT__Q", name: "Sathiyam TV", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/WO0Q9y7nciL5fa0BuVglFXo-llnpfCxa36hPWGx_MYT3_5k85ickclGPJshFeY7Cug_yPBsjjQ" },
  { id: "UCxRRfF6qIoYntp3zNOozonQ", name: "Zee Tamil News", genre: "tamil", language: "Tamil", logo: "https://yt3.googleusercontent.com/GJVGgzRXxK1FDoUpC8ztBHPu81PMnhc8inodKtEckH-rykiYLzg93HUQIoTIirwORynozMkR" },
  { id: "UCt4t-jeY85JegMlZ-E5UWtA", name: "Aaj Tak", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/e8YzAY8Y5P2a068WGiccAx5gJVZjHtVDnJdKoEkp6vMNSy_LzV8kN7Bn8gRIdOf57y8puxwqOpM" },
  { id: "UCRWFSbif-RFENbBrSiez1DA", name: "ABP News", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/cs6p1LSNJDQLhs9abvm8Sc_NT_SG5_6mHQo9ML2CtyIwOcHSDB48W4Apqjrg-LWMXRCXkv4Ai0U" },
  { id: "UCIvaYmXn910QMdemBG3v1pQ", name: "Zee News", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/TS6ObzI_MXbssyfyx0flQVm28pImVL4sJd1juAqQEiTpU9TOOV9smTFkqEUHzSy5EyEIUCwXmYI" },
  { id: "UC9CYT9gSNLevX5ey2_6CK0Q", name: "NDTV India", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/95hhgeU4bzgeSppmif-8A8jveJThMdHMwpx04an-TGYounr7CaViWIOqL4zbT4F0a_Si2bqH" },
  { id: "UCttspZesZIDEwwpVIgoZtWQ", name: "India TV", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/8VL4gMfdN2DAnnsyEHUkwxjzIIAs5DcoTeYRQLvS3ExNPu1Op0YsdhY9664A-FXNGScHRKoe" },
  { id: "UCPP3etACgdUWvizcES1dJ8Q", name: "News18 India", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/-9rj5xq11503L40XuWcrzpG5yogC9Jc8novQEqGgY1bzmnN9sGrvFQbnpz6JmwS6N7FqqdV-" },
  { id: "UCOutOIcn_oho8pyVN3Ng-Pg", name: "TV9 Bharatvarsh", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/F57JVOMEllFYGTb4-JrupgCdIXyET4r5JbWOcDdyDd8K4HUxadP_fgwqRshQj32Ifjso_8gnqVA" },
  { id: "UC7wXt18f2iA3EDXeqAVuKng", name: "Republic Bharat", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/AOhO1dXA-M9oWrImpl0WIB5FeH2ufehId3l7oT4Hs-_t-dMtG-jxtQyIKdYmbipR36xXkZSb" },
  { id: "UCMk9Tdc-d1BIcAFaSppiVkw", name: "Times Now Navbharat", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/ww29cixBbXhsOQVJOqbKZxgbrXcAmIrdcNV76W305TDatmZ6WiTkJDE-FDmMXLIkwRe9dT28Rg" },
  { id: "UCKwucPzHZ7zCUIf7If-Wo1g", name: "DD News", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/boJiw31wL-Q7F24kbNug_a7Jr433SUKG32Qg6Saq9b48bCDj5Zlj2wo9cRx3oZ0vCr3L7A_rgw" },
  { id: "UCISgnSNwqQ2i8lhCun3KtQg", name: "Sansad TV", genre: "hindi", language: "Hindi", logo: "https://yt3.googleusercontent.com/XzP36sr6nAhUhEUIWojKUi90bhzafV0Zkmt1vgLuUnk5P8auuDtWHsCNHhR8MznpsT07xVBN" },
  { id: "UCZFMm1mMw0F81Z37aaEzTUA", name: "NDTV", genre: "india", language: "English", logo: "https://yt3.googleusercontent.com/mOb3OXPZO0-7LmZ0Y4o_wz2imPJ7aFa_isYXg0awkLyL1ehglmsiQD4rWxwrUrfXLK9jlh35" },
  { id: "UCYPvAwZP8pZhSMW8qs7cVCw", name: "India Today", genre: "india", language: "English", logo: "https://yt3.googleusercontent.com/zmdnM_PEm9R4tR4FL4n2GdTZ3vxFFMTUuxl4Tkw18Okng69ik68jGaoFJnYqdVYlDgJHVr7G9w" },
  { id: "UCwqusr8YDwM-3mEYTDeJHzw", name: "Republic World", genre: "india", language: "English", logo: "https://yt3.googleusercontent.com/FrAieGazV-tntIEPk5M9HbnKOSaWr1UKGBucScJyiHlLNBNQq4H41yWFGCKUDMptraHC0NP7UvA" },
  { id: "UC6RJ7-PaXg6TIH2BzZfTV7w", name: "Times Now", genre: "india", language: "English", logo: "https://yt3.googleusercontent.com/tbt86hlboNiJbdDEbSzJAPxcs8f_NGc9PjowG_nv932vS1TM_o1hKpQBQKlhpVDe-wg9NJFWsg" },
  { id: "UCef1-8eOpJgud7szVPlZQAQ", name: "CNN-News18", genre: "india", language: "English", logo: "https://yt3.googleusercontent.com/SHQE0Y5rb996mAAUmkQZbJdSWj_rcce07GwKk4LTYkf9PKABaWtCEc_a6SjzZPqOgM8pP4kByXE" },
  { id: "UC_gUM8rL-Lrg6O3adPW9K1g", name: "WION", genre: "india", language: "English", logo: "https://yt3.googleusercontent.com/evxeFzRem76hjPRh_S_B5MvjNhl4yKjSrIzmvwFx3nyEWHBOPHA4jTum6Yys3HRR0IvYmWud" },
  { id: "UCWCEYVwSqr7Epo6sSCfUgiw", name: "Mirror Now", genre: "india", language: "English", logo: "https://yt3.googleusercontent.com/ZCQHmn7fa0wcjO9HzoX3sBee7ez9RcyG_QkGMQT4ooquc0CrulbJoS7FcZ3BlA4kWeOlBZiU8w" },
  { id: "UCGDQNvybfDDeGTf4GtigXaw", name: "DD India", genre: "india", language: "English", logo: "https://yt3.googleusercontent.com/4P1ivBexovhw7shJQPtzDWWsnRdSqUUyds7mCnZ4x573G-b4gk9DRNAZ1UYSTa-fx2NcKdck0CQ" },
  { id: "UCPXTXMecYqnRKNdqdVOGSFg", name: "TV9 Telugu", genre: "telugu", language: "Telugu", logo: "https://yt3.googleusercontent.com/ytc/AIdro_kINV9J3l1Tq1kyefK7yNS0-IkKG3AONgiu6HmUc19JjMs" },
  { id: "UCtzYV2L-m8ew93mZb3qhf5w", name: "NTV Telugu", genre: "telugu", language: "Telugu", logo: "https://yt3.googleusercontent.com/vMY2f6UhokN0msfWhTP2hpWGZUeCb01GTE1CAWXZNBcyI4cM96lo4oBq0EQFYz-_JLeUoSsmCZw" },
  { id: "UC_2irx_BQR7RsBKmUV9fePQ", name: "ABN Andhra Jyothi", genre: "telugu", language: "Telugu", logo: "https://yt3.googleusercontent.com/GOUJFhDsIS8NThKT15glg5g4X-AT1N5ggPk-J24Nf8g3zMpqxWoqcfQRZNzQ-uygy9C9PPDF4Q" },
  { id: "UCDCMjD1XIAsCZsYHNMGVcog", name: "V6 News", genre: "telugu", language: "Telugu", logo: "https://yt3.googleusercontent.com/ytc/AIdro_kl_HB7RxIxxf262dvKMtFAvjTbaeMTa2mgAjD6IXsZowF5" },
  { id: "UCQ_FATLW83q-4xJ2fsi8qAw", name: "Sakshi TV", genre: "telugu", language: "Telugu", logo: "https://yt3.googleusercontent.com/wxObdcwcNcCCm0gxCmWffTSHvqle0ES62mP-aTrmDsRLP1i5-_41K_G7K5inCrh8LouuLpW8Qg" },
  { id: "UCAR3h_9fLV82N2FH4cE4RKw", name: "TV5 News", genre: "telugu", language: "Telugu", logo: "https://yt3.googleusercontent.com/OYGLCc1PA-vv-6VufUc6S5BkwLyQmCylfz6RAzA_-VP2nuJxGHTKrYQMYZ9m5ZUoSl7JyQh40g" },
  { id: "UCfymZbh17_3T_UhgjkQ9fRQ", name: "10TV News", genre: "telugu", language: "Telugu", logo: "https://yt3.googleusercontent.com/4ZgsXfC58Iik9umJTJ36a-GeiyHULKjKhdJu__02MC9-QkPx1-HE1TA5PuPDsJbWUHfvHLcyWSw" },
  { id: "UCf8w5m0YsRa8MHQ5bwSGmbw", name: "Asianet News", genre: "malayalam", language: "Malayalam", logo: "https://yt3.googleusercontent.com/8eItmjbOfJwot8wd0-19KgtvF2ztf4np2qIVfJ1kMPv1ADi6wx9giU62B1j6xO0Ug2Idrqbncg" },
  { id: "UCP0uG-mcMImgKnJz-VjJZmQ", name: "Manorama News", genre: "malayalam", language: "Malayalam", logo: "https://yt3.googleusercontent.com/ZYxJvUMw4-3IZvUc7JP9IsZjOUbHQv5zJ9Tg4qZqSQF5ly2l28J8xekqgHFL7TtrUe1Rkh1Wsg" },
  { id: "UCup3etEdjyF1L3sRbU-rKLw", name: "24 News", genre: "malayalam", language: "Malayalam", logo: "https://yt3.googleusercontent.com/X_t333KRKpneIeUWhmRwWjXL5HOKQgIefYfs-Fn3sdLlu_zvqJAbSI8kPSYrK3yrZWwjQERM" },
  { id: "UC-f7r46JhYv78q5pGrO6ivA", name: "MediaOne", genre: "malayalam", language: "Malayalam", logo: "https://yt3.googleusercontent.com/ytc/AIdro_nFqgCQfk09vEWUTJ8YLJqTaahT-cqdX1fP8-rv7ZI5Kos" },
  { id: "UCFx1nseXKTc1Culiu3neeSQ", name: "Reporter TV", genre: "malayalam", language: "Malayalam", logo: "https://yt3.googleusercontent.com/bJDd0TLwG0dXlTmaX9RvX1Ch99KMWU8tqpMIXu6W46dNfIS7gK3pC243M--uLOHgPaNKTaQF" },
  { id: "UC-mMi78WJST4N5o8_i1FoXw", name: "News18 Kerala", genre: "malayalam", language: "Malayalam", logo: "https://yt3.googleusercontent.com/ytc/AIdro_noEGYn5NGuAElTdnJcp3vAZJYN5bM9ZDjFa7OfVxq2xw" },
  { id: "UC8dnBi4WUErqYQHZ4PfsLTg", name: "TV9 Kannada", genre: "kannada", language: "Kannada", logo: "https://yt3.googleusercontent.com/sFPIMlbYl4vQNNOm6OiiQo1V8OV8Cl_E8ZXmTPBs5YhKYxnsLzc6HK2reuqfpbYVxnESYwKhtQ" },
  { id: "UCjElJyiXmQXnWmceQ1JyKrA", name: "Asianet Suvarna News", genre: "kannada", language: "Kannada", logo: "https://yt3.googleusercontent.com/aecA4keuz7I2s2QBM7ZdB-zMvfDc5Nh3D0-9OvQFhNegQxsOO-eZSqoaqT1zjQsHuRGUm4Oka0o" },
  { id: "UCH7nv1A9xIrAifZJNvt7cgA", name: "ABP Majha", genre: "regional", language: "Marathi", logo: "https://yt3.googleusercontent.com/ytc/AIdro_nD-S56z9X07knh80RdBw0HL-KP7VeHrdN8_NeQs5KrRow" },
  { id: "UCdOSeEq9Cs2Pco7OCn2_i5w", name: "TV9 Marathi", genre: "regional", language: "Marathi", logo: "https://yt3.googleusercontent.com/HB8cDZ8136P8A3e-YlAYHN8hsSIqfFweGFkXT_ZUi_3iRozZiLoUwCjTYHzFx10KSD1x7MMcKw" },
  { id: "UCVbsFo8aCgvIRIO9RYwsQMA", name: "Zee 24 Taas", genre: "regional", language: "Marathi", logo: "https://yt3.googleusercontent.com/RRbXQPXK-tt6J8ewGJ2QMc_omiWW_nIJ_5ST1FXtrgZ-zFm8HbYQPX_Fxih5HSXf4bwTfgkzgoE" },
  { id: "UCv3rFzn-GHGtqzXiaq3sWNg", name: "ABP Ananda", genre: "regional", language: "Bengali", logo: "https://yt3.googleusercontent.com/ytc/AIdro_kLTXHZwzmSJJh3W6bm_134dfLEh_vjEpjL8QE8Yn4l6cs" },
  { id: "UCbf0XHULBkTfv2hBjaaDw9Q", name: "News18 Bangla", genre: "regional", language: "Bengali", logo: "https://yt3.googleusercontent.com/0pVAsTdgTX-iREI9xZUMsYbqjpclujOiC7mocZIvLlWYVmhKRP131kzwVzM-i63lQz2YMMXo" },
  { id: "UCdF5Q5QVbYstYrTfpgUl0ZA", name: "Zee 24 Ghanta", genre: "regional", language: "Bengali", logo: "https://yt3.googleusercontent.com/ou3JhDnH8ChdzRKooH5hGjTRGKpr9dGhi7lv7QW2zgmrnme0HbPKc8qI3yu8ZdI6NZna-CdJFw" },
  { id: "UCQLEbraENUGWh6p1Rv664rQ", name: "PTC News", genre: "regional", language: "Punjabi", logo: "https://yt3.googleusercontent.com/nI9wmNT-LY0UTSamnSf7pPmNz3n4k6hzoKNUXRvgczPlqO8PV24RDEZc3bp8bfWhGcl9rhuU" },
  { id: "UCmRbHAgG2k2vDUvb3xsEunQ", name: "CNBC-TV18", genre: "business", language: "English", logo: "https://yt3.googleusercontent.com/Lx0d55mPtYcBtRL9EkvtT2HOAZLLpk2-FrRmyajJuf4NVwWH5Qm5pw0GcPGCqGAfwOKWZBgJ9A" },
  { id: "UCQIycDaLsBpMKjOCeaKUYVg", name: "CNBC Awaaz", genre: "business", language: "Hindi", logo: "https://yt3.googleusercontent.com/WtM9ZMpGO79fza5Bd0A51JOjsm6rX6_aNMZdw6m1hTv8viMWJo5nvHzWxHg8auRkelGPkCDHCSw" },
  { id: "UCI_mwTKUhicNzFrhm33MzBQ", name: "ET Now", genre: "business", language: "English", logo: "https://yt3.googleusercontent.com/uNszhFa92_t23EHKYhPxytuNokzFeRq9iilXrMYuQZIyJXTRRTcOlvHFs4tDfQbih-OBhK6OZQ" },
  { id: "UC3uJIdRFTGgLWrUziaHbzrg", name: "NDTV Profit", genre: "business", language: "English", logo: "https://yt3.googleusercontent.com/dkkB18FyGVXnllvRjSp9j2Nbt1ONAaVyzvuwZWtU91zS1d6dVMGEQB_i7321zQjxUn1IDsSq9pI" },
  { id: "UCkXopQ3ubd-rnXnStZqCl2w", name: "Zee Business", genre: "business", language: "Hindi", logo: "https://yt3.googleusercontent.com/sxHEe-On1euLaHO6gssZiJXWQpRgjy7duGBWC9qPmDEul_AfSvthGaGOc3uRZEhTUchMBEOJlp0" },
  { id: "UCIALMKvObZNtJ6AmdCLP7Lg", name: "Bloomberg", genre: "business", language: "English", logo: "https://yt3.googleusercontent.com/4-w44catDebzaDSUWgereql0G5_z5o7VpJXuIYL_eZ3H1vXy0lTmrole9V500jTUXCnQPZ5CuKQ" },
  { id: "UCNye-wNBqNL5ZzHSJj3l8Bg", name: "Al Jazeera English", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/XsTga3Nsfc1E6ZgC6HfHfzTG_3zhuZleOnsKxSK2aILMjwkkIm-0vdALFaU-yt0Lw07iLtbSifk" },
  { id: "UCknLrEdhRCp1aegoMqRaCZg", name: "DW News", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/NSOdTQTWlqMy8O_j32dx-ftfTCHMOt04Hm7KZ4pfAK6-eQzQSZMWvvss90kG8KQfJ7iNP3phyA" },
  { id: "UCQfwfsi5VrQ8yKZ-UWmAEFg", name: "France 24", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/ytc/AIdro_n_QTJ5-GLGnftQFkb7Kp36W2eBH3H-7ZqTQxzFkkqGrIE" },
  { id: "UCoMdktPbSTixAyNGwb-UYkQ", name: "Sky News", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/dGnkztdrLtXRlzkdqReeL-NES2761xxmNVcJhGKqFpR0vQBoP9XaxnXF95FDpwrjyFr2iJvV8Es" },
  { id: "UCSrZ3UV4jOidv8ppoVuvW9Q", name: "Euronews", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/8MyE7rxMBfLZOpYkJVJFm1C8I9jxbceBbOJS9OhrepZMVGxGV-OEJU-UdLOew_qR_l-knETWeu4" },
  { id: "UCBi2mrWuNuyYy4gbM6fU18Q", name: "ABC News", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/GJ8V0NX6NddGh9bf4zED4tsjPjjBK2hdp5FWHMy09pV7sdSkkE3yEhCRSch4waEb9ZavyUrWfw" },
  { id: "UCeY0bbntWzzVIaj2z3QigXg", name: "NBC News", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/PJj5jtuEOi5UmkFy4IBonj5WcabNcnJAIJe-jZMd1ArwIuVyQxFH_2zryBHwvfv6mJujwRpWDCM" },
  { id: "UC83jt4dlz1Gjl58fzQrrKZg", name: "CNA", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/-rE0W1GTFDHNy9pd2pkbItVQM6Jcp_hWwD4pUURoArQ2TvZ1TFernWqXFGJXKIYTN5IQtnxkUA" },
  { id: "UC7fWeaHhqgM4Ry-RMpM2YYw", name: "TRT World", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/luLQWmGFG4iDC1U_2JlzZ1mquci_sUdfZfFl4eWgBkDpW6tvZT0MEA4c4JebJdi9hCo518q1" },
  { id: "UCSPEjw8F2nQDtmUKPFNF7_A", name: "NHK World", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/ytc/AIdro_m9YDtPWqgZW91_-QTdsVWLbnR0ZQ1BaHX38ZcSRVGnfd0" },
  { id: "UCVgO39Bk5sMo66-6o6Spn6Q", name: "ABC Australia", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/sc9xa2bYk6pIuKX3qgMHSrxEkuPmg57JMl_lRaJqCZxuSIeQt1B6BV23c-16Q3b7Aep0on1b" },
  { id: "UCuFFtHWoLl5fauMMD5Ww2jA", name: "CBC News", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/9bJu0WRWPRgja30h3i5gh3Mg4T94dVfcm6L8SEhjkM3j-AwqFKQZp1JxLhXpSVYzQjJTOXiw2vM" },
  { id: "UCJg9wBPyKMNA5sRDnvzmkdg", name: "LiveNOW from FOX", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/AqzY5ePezRAQ2136-TbM_88d43JfIovkzztge92WKQ4K_ISfJMFA9yuX0Nw87DLWms4W9r2c3Q" },
  { id: "UC0vn8ISa4LKMunLbzaXLnOQ", name: "GB News", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/9ksXs_KyV9zVSb0gnpUzHy8BB9F7V8Trym2cBW_w5tiPTih5DxNXjd2bGKs-IDlxei_1koiZHg" },
  { id: "UC1_E8NeF5QHY2dtdLRBCCLA", name: "Africanews", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/supFnsx-hsuLdP_Dvj4uJoT_LpvM5_9ctZRwZ_IdiI5GbVjI1BjXhEToXMuxRCmPKXmh44iQnA" },
  { id: "UCgrNz-aDmcr2uuto8_DL2jg", name: "CGTN", genre: "world", language: "English", logo: "https://yt3.googleusercontent.com/ZswtbrleL4K7ameGvmiWb-FTsBCPpWf9Awwt6rUTQtbKe-sf1MbdvxtCGAqcdp7rksGs0oi1" },
  { id: "UCkAGrHCLFmlK3H2kd6isipg", name: "Mr Bean", genre: "fun", language: "English", logo: "https://yt3.googleusercontent.com/tpT5MZ13fVj6IX3z9tnprz83vIH7-PfKOpH4Hr--HcIDH4__AFf6irmC6dyFe5PRzNetmJ02RDY" },
  { id: "UCxcnsr1R5Ge_fbTu5ajt8DQ", name: "Bob Ross", genre: "fun", language: "English", logo: "https://yt3.googleusercontent.com/_JeSHmzSY045bgMXcxOIXTSdURg8BvhrlUFIXqcmbL5hZONejX8eOuoErMYdaerrXqkP1LasaQ" },
  { id: "UCJsZHPR1jqKu-soDmKNMBFg", name: "TV5MONDE", genre: "fun", language: "French", logo: "https://yt3.googleusercontent.com/XDbdehoVvjmIXJZDNJNEUDFtB-GiQSe0NETR5mZoZp5uPAC_kaOU1G16PNvJqnFfwJ-DSRvQF2g" },
  { id: "UCJ5v_MCY6GNUBTO8-D3XoAg", name: "WWE", genre: "sports", language: "English", logo: "https://yt3.googleusercontent.com/ytc/AIdro_muzDjR0hfGdlXBS-2A8NfR-Q9e-PO96K-gxrm2i1jSStI7" },
  { id: "UChuLeaTGRcfzo0UjL-2qSbQ", name: "World Surf League", genre: "sports", language: "English", logo: "https://yt3.googleusercontent.com/YQoVzEJ1DqlXxZO4l5ITeNWJT_6oHJQzzEjEU0YWmusfI-MoB3NfhR-SI3amNo4fxb1x8a9wHw" },
  { id: "UCtInrnU3QbWqFGsdKT1GZtg", name: "FIBA Basketball", genre: "sports", language: "English", logo: "https://yt3.googleusercontent.com/J09pwEf655991JjUDUvEqBb24t5oYoLeihQ0FL9AP06KEo-w58J8v8AgxiCVIky_I5J4Ly19" },
  { id: "UCSJ4gkVC6NrvII8umztf0Ow", name: "Lofi Girl", genre: "music", language: "English", logo: "https://yt3.googleusercontent.com/REcZL_LGu0DaDaC-G7VIbN0uE_5l-i_dw6ZvOETRnY3pRhUmfkOq6C1MLephPZkV4VSzQAhEi_4" },
  { id: "UCOxqgCwgOqC2lMqC5PYz_Dg", name: "Chillhop Music", genre: "music", language: "English", logo: "https://yt3.googleusercontent.com/5sz00tGeNdll17IqVECF7s7shUzz0nlirAK86WgY0yz7-4t2S51_XMvjM7HaJfdwNlM6rm_Hrg" },
  { id: "UCJhjE7wbdYAae1G25m0tHAA", name: "Cafe Music BGM", genre: "music", language: "English", logo: "https://yt3.googleusercontent.com/ytc/AIdro_nrs6F_WGx11R1J9rjfsjgDnUJPb0F38JzM1g70q7JLCls" },
  { id: "UCjzHeG1KWoonmf9d5KBvSiw", name: "Soothing Relaxation", genre: "music", language: "English", logo: "https://yt3.googleusercontent.com/iXm_TniUe0iI9JPfyqk-FKc4Wllsq54HK3nNQjwdY_eMNBRUTJHvl8CXooNgrejaSV7m68vR" },
  { id: "UCwobzUc3z-0PrFpoRxNszXQ", name: "Yellow Brick Cinema", genre: "music", language: "English", logo: "https://yt3.googleusercontent.com/LTBo76IZeOGBksUuAyzPu4Rruj-O6Jv6GjXtyQCvgjrMQC7neOcEjVAorRDkzvTfofmdhdXt" },
  { id: "UCS2Y83GD-fc7qqgNW5uj41g", name: "SVBC TTD", genre: "fun", language: "Telugu", logo: "https://yt3.googleusercontent.com/ytc/AIdro_mfAUc7DTGQgkazQJiDcL764YmHHKo2gWxxLtAALOIJm4I" },
  { id: "UC-2KSeUU5SMCX6XLRD-AEvw", name: "Explore Nature Cams", genre: "nature", language: "English", logo: "https://yt3.googleusercontent.com/ytc/AIdro_njJhFIyFuOAL-5sOx1CRsBjTDVLm1nGPOxO6J5ADU-fSc" },
  { id: "UCnM5iMGiKsZg-iOlIO2ZkdQ", name: "Monterey Bay Aquarium", genre: "nature", language: "English", logo: "https://yt3.googleusercontent.com/QQzt4UB9VlT5zHh_PgEFlfYohvaps1_ZlPLcutwDI3A3koJgZsH-rFRFqJ81N3M45UDKsdL9yg" },
  { id: "UC9X6gGKDv2yhMoofoeS7-Gg", name: "NamibiaCam", genre: "nature", language: "English", logo: "https://yt3.googleusercontent.com/uHOBxP8P0mu0GKcRMxeT12ayNE6miNaAm7u1eyRNzDq3YNlUrs-UPPjRV2NE8ht1UiRwKkRmThw" },
  { id: "UC6qrG3W8SMK0jior2olka3g", name: "EarthCam", genre: "nature", language: "English", logo: "https://yt3.googleusercontent.com/PfomW17xQMZC2KTaK7xF_Oa2A_BFYwHkOW4ZA2pjLQ0V5Hvn-VaT6vPYnJWOIqWaMbRiubg7WQ" },
  { id: "UCOIkT9bq-1N2BvrsBjhNlag", name: "Virtual Railfan", genre: "nature", language: "English", logo: "https://yt3.googleusercontent.com/k3UvBHoJz9vNraAcj2nYTAKSDEPDVqNlJasWlindYoB4Xj-yr0aI-uN6qxOYHWvajA7dB5auOA" },
  { id: "UCLA_DiR1FfKNvjuUpBHmylQ", name: "NASA", genre: "space", language: "English", logo: "https://yt3.googleusercontent.com/eIf5fNPcIcj9ig-wZBeq4stFy1lgjWTW1nLT5dYlFkHZprZ03QBiMcbpwNMB6XSBjrSFGtAGQg" },
  { id: "UCkvW_7kp9LJrztmgA4q4bJQ", name: "Sen 4K Earth", genre: "space", language: "English", logo: "https://yt3.googleusercontent.com/Uw3qkgJffPHEfcLYV_H-dOJOoyaSYSJmQQAsk3_zOdLfWpN73w-aOBI6sZLteSw8vlWhA12R" },
  { id: "UCSUu1lih2RifWkKtDOJdsBA", name: "NASASpaceflight", genre: "space", language: "English", logo: "https://yt3.googleusercontent.com/nDf29MGJSu5YrnAAdL2ofQsOTaOb74D7ILcgIr_7xJNJMSaGMcv5I366SF32oSUM7VO6PHYQpQ" },
  { id: "UCFwMITSkc1Fms6PoJoh1OUQ", name: "LabPadre Space", genre: "space", language: "English", logo: "https://yt3.googleusercontent.com/hxm47s9tbQYhFuqSA7XOpdI-vMQpuigBG-45wsPtt6QfxzSiQXBCkGqFDAY4ecGEDDOv5rpe" },
];

const byId = new Map(CHANNELS.map((c) => [c.id, c]));
export const channelOf = (id: string) => byId.get(id);

export const LANGUAGES = [...new Set(CHANNELS.map((c) => c.language))];

/** The channel `step` places further in `list`, round and round. */
export function neighbour(list: TvChannel[], id: string, step: number): TvChannel | undefined {
  if (list.length < 2) return undefined;
  const at = list.findIndex((c) => c.id === id);
  return at < 0 ? list[0] : list[(at + step + list.length) % list.length];
}
