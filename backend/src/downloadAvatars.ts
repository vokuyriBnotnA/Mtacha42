// import * as fs from 'fs';
// import * as path from 'path';
// import * as https from 'https';

// const OUTPUT_DIR_MALE = path.join(__dirname, '../uploads/avatars/male');
// const OUTPUT_DIR_FEMALE = path.join(__dirname, '../uploads/avatars/female');
// const NUM_AVATARS_PER_GENDER = 10;

// // Убедимся, что директории существуют
// if (!fs.existsSync(OUTPUT_DIR_MALE)) {
//   fs.mkdirSync(OUTPUT_DIR_MALE, { recursive: true });
// }
// if (!fs.existsSync(OUTPUT_DIR_FEMALE)) {
//   fs.mkdirSync(OUTPUT_DIR_FEMALE, { recursive: true });
// }

// // Цвета кожи
// const SKIN_COLORS = ['ecad80', 'f2d3b1'];

// // Разные цвета фона
// const BG_COLORS = [
//   'b6e3f4', 'c0aede', 'd1d4f9', 'ffd5dc', 'ffdfbf',
//   'a8e6cf', 'ffd3b6', 'ffaaa5', 'ff8b94', 'ffeaa7'
// ];

// function downloadImage(url: string, filepath: string): Promise<void> {
//   return new Promise((resolve, reject) => {
//     https
//       .get(url, (response) => {
//         if (response.statusCode !== 200) {
//           reject(new Error(`Failed to download: ${response.statusCode}`));
//           return;
//         }

//         const fileStream = fs.createWriteStream(filepath);
//         response.pipe(fileStream);

//         fileStream.on('finish', () => {
//           fileStream.close();
//           resolve();
//         });

//         fileStream.on('error', (err) => {
//           fs.unlink(filepath, () => {});
//           reject(err);
//         });
//       })
//       .on('error', reject);
//   });
// }

// function randomChoice<T>(array: T[]): T {
//   return array[Math.floor(Math.random() * array.length)];
// }

// async function downloadAvatars() {
//   console.log('Downloading avatars...');

//   const styleToUse = 'avataaars'; // стиль с возможностью задавать пол

//   // Загружаем мужские аватары
//   console.log('Downloading male avatars...');
//   for (let i = 1; i <= NUM_AVATARS_PER_GENDER; i++) {
//     const seed = `male${i}`;
//     const skinColor = randomChoice(SKIN_COLORS);
//     const bgColor = randomChoice(BG_COLORS);
//     const url = `https://api.dicebear.com/7.x/${styleToUse}/svg?seed=${seed}&skinColor=${skinColor}&backgroundColor=${bgColor}`;
//     const filepath = path.join(OUTPUT_DIR_MALE, `avatar${i}.svg`);

//     try {
//       await downloadImage(url, filepath);
//       console.log(`Downloaded male avatar ${i}/${NUM_AVATARS_PER_GENDER}`);
//     } catch (error) {
//       console.error(`Failed to download male avatar ${i}:`, error);
//     }
//   }

//   // Загружаем женские аватары
//   console.log('Downloading female avatars...');
//   for (let i = 1; i <= NUM_AVATARS_PER_GENDER; i++) {
//     const seed = `female${i}`;
//     const skinColor = randomChoice(SKIN_COLORS);
//     const bgColor = randomChoice(BG_COLORS);
//     const url = `https://api.dicebear.com/7.x/${styleToUse}/svg?seed=${seed}&skinColor=${skinColor}&backgroundColor=${bgColor}`;
//     const filepath = path.join(OUTPUT_DIR_FEMALE, `avatar${i}.svg`);

//     try {
//       await downloadImage(url, filepath);
//       console.log(`Downloaded female avatar ${i}/${NUM_AVATARS_PER_GENDER}`);
//     } catch (error) {
//       console.error(`Failed to download female avatar ${i}:`, error);
//     }
//   }

//   console.log('All avatars downloaded successfully!');
//   console.log(`Created ${NUM_AVATARS_PER_GENDER} male and ${NUM_AVATARS_PER_GENDER} female avatars`);
// }

// downloadAvatars().catch(console.error);
