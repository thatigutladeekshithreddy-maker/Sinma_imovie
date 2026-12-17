import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import connectDB from './config/db.js';
import User from './models/User.js';
import Category from './models/Category.js';
import Theatre from './models/Theatre.js';
import Movie from './models/Movie.js';
import Show from './models/Show.js';
import Watchlist from './models/Watchlist.js';
import Review from './models/Review.js';
import Booking from './models/Booking.js';
import SeatReservation from './models/SeatReservation.js';
import CancelledShow from './models/CancelledShow.js';
import WalletTransaction from './models/WalletTransaction.js';
import { CLEANING_GAP_MINUTES, parseTimeToMinutes } from './utils/timeUtils.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Remove old dummy generated SVG posters from server/uploads if present
const cleanupOldDummyPosters = () => {
  const uploadsDir = path.join(__dirname, 'uploads');
  if (!fs.existsSync(uploadsDir)) return;
  for (const file of fs.readdirSync(uploadsDir)) {
    if (/^poster-\d+\.svg$/i.test(file)) {
      fs.unlinkSync(path.join(uploadsDir, file));
    }
  }
};

const seedDatabase = async () => {
  try {
    await connectDB();
    cleanupOldDummyPosters();
    console.log('Clearing existing database collections...');

    await Promise.all([
      SeatReservation.deleteMany(),
      Booking.deleteMany(),
      WalletTransaction.deleteMany(),
      CancelledShow.deleteMany(),
      Show.deleteMany(),
      Review.deleteMany(),
      Watchlist.deleteMany(),
      Movie.deleteMany(),
      Theatre.deleteMany(),
      Category.deleteMany(),
      User.deleteMany()
    ]);

    // 1. Seed Categories
    const categories = await Category.insertMany([
      { name: 'Action', slug: 'action', description: 'High-octane stunts, battles, and adrenaline-packed spectacles.' },
      { name: 'Comedy', slug: 'comedy', description: 'Witty stories, feel-good humor, and laugh-out-loud adventures.' },
      { name: 'Romance', slug: 'romance', description: 'Heartfelt love stories, chemistry, and emotional journeys.' },
      { name: 'Thriller', slug: 'thriller', description: 'Edge-of-your-seat suspense, twists, and psychological tension.' },
      { name: 'Horror', slug: 'horror', description: 'Chilling mysteries, supernatural dread, and midnight scares.' },
      { name: 'Sci-Fi', slug: 'sci-fi', description: 'Futuristic worlds, space odysseys, and mind-bending technology.' },
      { name: 'Drama', slug: 'drama', description: 'Character-driven cinema exploring triumph, sacrifice, and resilience.' }
    ]);

    const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c._id]));

    // 2. Seed Theatres (200-capacity & 300-capacity layouts with multiple dedicated screens)
    const pvrKadapa = await Theatre.create({
      name: 'PVR Cinemas',
      city: 'Kadapa',
      location: 'Seven Roads Circle, Kadapa',
      screenName: 'Screen 1 - IMAX Laser',
      screens: ['Screen 1 - IMAX Laser', 'Screen 2 - 4DX Atrium', 'Screen 3 - Gold Lounge', 'Screen 4 - Classic'],
      formats: ['2D', '3D', 'IMAX', '4DX', 'Dolby Atmos'],
      showtimes: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'],
      sections: [
        { name: 'Silver', type: 'standard', rows: 4, seatsPerRow: 20, price: 150 },
        { name: 'Gold', type: 'standard', rows: 5, seatsPerRow: 20, price: 250 },
        { name: 'Couple', type: 'couple', rows: 1, seatsPerRow: 10, price: 600 }
      ],
      isActive: true
    });

    const ambHyderabad = await Theatre.create({
      name: 'AMB Cinemas',
      city: 'Hyderabad',
      location: 'Gachibowli, Hyderabad',
      screenName: 'Screen 2 - Grand Dolby & IMAX',
      screens: ['Screen 1 - IMAX', 'Screen 2 - Grand Dolby & IMAX', 'Screen 3 - Platinum', 'Screen 4 - Classic'],
      formats: ['2D', '3D', 'IMAX', 'Dolby Atmos'],
      showtimes: ['10:00 AM', '01:30 PM', '05:15 PM', '09:00 PM'],
      sections: [
        { name: 'Silver', type: 'standard', rows: 6, seatsPerRow: 20, price: 150 },
        { name: 'Gold', type: 'standard', rows: 7, seatsPerRow: 20, price: 250 },
        { name: 'Couple', type: 'couple', rows: 2, seatsPerRow: 10, price: 600 }
      ],
      isActive: true
    });

    // 3. Seed Users (1 Admin + 2 Users)
    const admin = await User.create({
      name: 'Elena Vance (Admin)',
      email: 'admin@cinevault.com',
      password: 'Admin@123',
      role: 'admin',
      interests: [catBySlug['action'], catBySlug['drama'], catBySlug['sci-fi']],
      isActive: true
    });

    const alex = await User.create({
      name: 'Alex Mercer',
      email: 'alex@cinevault.com',
      password: 'User@123',
      role: 'user',
      interests: [catBySlug['action'], catBySlug['sci-fi'], catBySlug['thriller']],
      isActive: true
    });

    const maya = await User.create({
      name: 'Maya Lin',
      email: 'maya@cinevault.com',
      password: 'User@123',
      role: 'user',
      interests: [catBySlug['drama'], catBySlug['thriller']],
      isActive: true
    });

    // 4. Seed Official Movie Lineup with Theatre Assignments
    const bothTheatres = [
      { theatre: pvrKadapa._id, showtimes: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'] },
      { theatre: ambHyderabad._id, showtimes: ['10:00 AM', '01:30 PM', '05:15 PM', '09:00 PM'] }
    ];

    const movieSpecs = [
      {
        title: 'Ramayana: Part 1',
        language: 'Hindi',
        releaseDate: new Date('2026-11-05'),
        categories: [catBySlug['drama'], catBySlug['action']],
        description:
          'An epic big-screen retelling of duty, exile, and valor as Prince Rama embarks on a perilous journey across ancient kingdoms when darkness threatens dharma.',
        duration: 165,
        posterUrl: '/posters/ramayana.jpg',
        bannerUrl: '/posters/ramayana.jpg',
        status: 'now_showing',
        movieType: 'Blockbuster',
        formats: ['IMAX', '3D', 'Dolby Atmos', '2D'],
        theatres: bothTheatres,
        ticketPrice: 150,
        keywords: ['epic', 'mythology', 'valor', 'kingdom', 'imax'],
        director: 'Nitesh Tiwari',
        cast: [
          { name: 'Ranbir Kapoor', character: 'Lord Rama', role: 'Lead Actor' },
          { name: 'Sai Pallavi', character: 'Sita', role: 'Lead Actress' },
          { name: 'Yash', character: 'Ravana', role: 'Antagonist' }
        ],
        isFeatured: true,
        isTrending: true,
        popularityScore: 98
      },
      {
        title: 'Eetha',
        language: 'Hindi',
        releaseDate: new Date('2026-12-04'),
        categories: [catBySlug['drama']],
        description:
          'Set along a bustling small-town riverfront, Eetha follows a determined folk artist fighting to preserve her family legacy amid rapid social change.',
        duration: 138,
        posterUrl: '/posters/eetha.jpg',
        bannerUrl: '/posters/eetha.jpg',
        status: 'now_showing',
        movieType: 'Feature Film',
        formats: ['Dolby Atmos', '2D'],
        theatres: [
          { theatre: pvrKadapa._id, showtimes: ['11:30 AM', '03:00 PM', '06:30 PM'] }
        ],
        ticketPrice: 150,
        keywords: ['folk', 'heritage', 'family', 'resilience', 'music'],
        director: 'Laxman Utekar',
        cast: [
          { name: 'Shraddha Kapoor', character: 'Eetha', role: 'Lead Actress' },
          { name: 'Randeep Hooda', character: 'Bhanu', role: 'Co-Star' }
        ],
        isFeatured: true,
        isTrending: true,
        popularityScore: 88
      },
      {
        title: 'Jailer 2',
        language: 'Tamil',
        releaseDate: new Date('2026-10-15'),
        categories: [catBySlug['action'], catBySlug['thriller']],
        description:
          'When an international syndicate targets his former associates, retired prison warden Muthuvel Pandian steps back into the shadows for a high-stakes reckoning.',
        duration: 158,
        posterUrl: '/posters/jailer-2.jpg',
        bannerUrl: '/posters/jailer-2.jpg',
        status: 'now_showing',
        movieType: 'Action Thriller',
        formats: ['IMAX', '4DX', 'Dolby Atmos', '2D'],
        theatres: bothTheatres,
        ticketPrice: 150,
        keywords: ['action', 'swag', 'syndicate', 'revenge', 'mass'],
        director: 'Nelson Dilipkumar',
        cast: [
          { name: 'Rajinikanth', character: 'Muthuvel Pandian', role: 'Lead Actor' },
          { name: 'Ramya Krishnan', character: 'Vijaya', role: 'Co-Star' },
          { name: 'Vinayakan', character: 'Varman Associate', role: 'Supporting' }
        ],
        isFeatured: true,
        isTrending: true,
        popularityScore: 95
      },
      {
        title: 'Drishyam 3: The Conclusion',
        language: 'Hindi',
        releaseDate: new Date('2026-10-02'),
        categories: [catBySlug['thriller'], catBySlug['drama']],
        description:
          'As a reopened investigation closes in from every angle, Vijay Salgaonkar faces his final and deadliest battle of wits to protect his family.',
        duration: 152,
        posterUrl: '/posters/drishyam-3.jpg',
        bannerUrl: '/posters/drishyam-3.jpg',
        status: 'now_showing',
        movieType: 'Action Thriller',
        formats: ['Dolby Atmos', '2D'],
        theatres: bothTheatres,
        ticketPrice: 150,
        keywords: ['investigation', 'alibi', 'suspense', 'family', 'mindgame'],
        director: 'Abhishek Pathak',
        cast: [
          { name: 'Ajay Devgn', character: 'Vijay Salgaonkar', role: 'Lead Actor' },
          { name: 'Tabu', character: 'Meera Deshmukh', role: 'Co-Star' },
          { name: 'Akshaye Khanna', character: 'IG Tarun Ahlawat', role: 'Co-Star' }
        ],
        isFeatured: false,
        isTrending: true,
        popularityScore: 92
      },
      {
        title: 'Irumudi',
        language: 'Telugu',
        releaseDate: new Date('2026-08-21'),
        categories: [catBySlug['action'], catBySlug['drama']],
        description:
          'A devout young man on a sacred pilgrimage finds his faith and courage tested when he becomes the sole protector of a village caught in a fierce turf conflict.',
        duration: 146,
        posterUrl: '/posters/irumudi.jpg',
        bannerUrl: '/posters/irumudi.jpg',
        status: 'now_showing',
        movieType: 'Feature Film',
        formats: ['Dolby Atmos', '2D'],
        theatres: bothTheatres,
        ticketPrice: 150,
        keywords: ['pilgrimage', 'devotion', 'courage', 'village', 'action'],
        director: 'Siva Nirvana',
        cast: [
          { name: 'Nani', character: 'Karthik', role: 'Lead Actor' },
          { name: 'Keerthy Suresh', character: 'Anjali', role: 'Lead Actress' }
        ],
        isFeatured: false,
        isTrending: false,
        popularityScore: 84
      },
      {
        title: 'Avengers: Doomsday',
        language: 'English',
        releaseDate: new Date('2026-12-17'),
        categories: [catBySlug['action'], catBySlug['sci-fi']],
        description:
          'As multiversal incursions fracture reality, Earth’s fractured heroes must unite against Victor Von Doom’s grand design to reshape existence itself.',
        duration: 162,
        posterUrl: '/posters/avengers-doomsday.jpg',
        bannerUrl: '/posters/avengers-doomsday.jpg',
        status: 'coming_soon',
        movieType: 'Sci-Fi Epic',
        formats: ['IMAX', '4DX', '3D', '2D'],
        theatres: bothTheatres,
        ticketPrice: 150,
        keywords: ['multiverse', 'superheroes', 'doom', 'imax', 'advance'],
        director: 'Anthony & Joe Russo',
        cast: [
          { name: 'Robert Downey Jr.', character: 'Doctor Doom', role: 'Lead Antagonist' },
          { name: 'Chris Evans', character: 'Steve Rogers', role: 'Featured' },
          { name: 'Pedro Pascal', character: 'Reed Richards', role: 'Co-Star' }
        ],
        isFeatured: true,
        isTrending: true,
        popularityScore: 99
      },
      {
        title: 'Dune: Part Three',
        language: 'English',
        releaseDate: new Date('2026-12-18'),
        categories: [catBySlug['sci-fi'], catBySlug['drama']],
        description:
          'Twelve years into his reign over the known universe, Paul Atreides confronts deadly political conspiracies and the haunting cost of prophetic power.',
        duration: 168,
        posterUrl: '/posters/dune-part-three.jpg',
        bannerUrl: '/posters/dune-part-three.jpg',
        status: 'coming_soon',
        movieType: 'Sci-Fi Epic',
        formats: ['IMAX', 'Dolby Atmos', '2D'],
        theatres: bothTheatres,
        ticketPrice: 150,
        keywords: ['arrakis', 'desert', 'prophecy', 'empire', 'imax'],
        director: 'Denis Villeneuve',
        cast: [
          { name: 'Timothée Chalamet', character: 'Paul Atreides', role: 'Lead Actor' },
          { name: 'Zendaya', character: 'Chani', role: 'Lead Actress' },
          { name: 'Florence Pugh', character: 'Princess Irulan', role: 'Co-Star' }
        ],
        isFeatured: true,
        isTrending: true,
        popularityScore: 96
      },
      {
        title: 'King',
        language: 'Hindi',
        releaseDate: new Date('2026-12-24'),
        categories: [catBySlug['action'], catBySlug['thriller']],
        description:
          'A ruthless underworld mentor takes a young protégé under his wing across European safe houses, sparking a deadly power struggle when old loyalties fracture.',
        duration: 154,
        posterUrl: '/posters/king.jpg',
        bannerUrl: '/posters/king.jpg',
        status: 'coming_soon',
        movieType: 'Action Thriller',
        formats: ['IMAX', '4DX', '2D'],
        theatres: [
          { theatre: ambHyderabad._id, showtimes: ['10:00 AM', '01:30 PM', '05:15 PM', '09:00 PM'] },
          { theatre: pvrKadapa._id, showtimes: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'] }
        ],
        ticketPrice: 150,
        keywords: ['underworld', 'mentor', 'heist', 'stylish', 'thriller'],
        director: 'Siddharth Anand',
        cast: [
          { name: 'Shah Rukh Khan', character: 'The King', role: 'Lead Actor' },
          { name: 'Suhana Khan', character: 'Anya', role: 'Co-Star' },
          { name: 'Abhishek Bachchan', character: 'Vikram', role: 'Antagonist' }
        ],
        isFeatured: false,
        isTrending: true,
        popularityScore: 94
      }
    ];

    const createdMovies = [];
    for (const spec of movieSpecs) {
      const movie = await Movie.create({
        ...spec,
        rating: 0,
        ratingsCount: 0,
        createdBy: admin._id
      });
      createdMovies.push(movie);
    }

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // 4B. Seed non-overlapping Show records across screens for Today & Tomorrow (duration + 20m cleaning gap respected)
    const pvrSlotMovies = [
      { movie: createdMovies[0], screen: pvrKadapa.screens[0], timings: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'] },
      { movie: createdMovies[5], screen: pvrKadapa.screens[1], timings: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'] },
      { movie: createdMovies[2], screen: pvrKadapa.screens[2], timings: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'] },
      { movie: createdMovies[1], screen: pvrKadapa.screens[3], timings: ['11:30 AM', '03:00 PM', '06:30 PM'] }
    ];
    const ambSlotMovies = [
      { movie: createdMovies[0], screen: ambHyderabad.screens[0], timings: ['10:00 AM', '01:30 PM', '05:15 PM', '09:00 PM'] },
      { movie: createdMovies[5], screen: ambHyderabad.screens[1], timings: ['10:00 AM', '01:30 PM', '05:15 PM', '09:00 PM'] },
      { movie: createdMovies[3], screen: ambHyderabad.screens[2], timings: ['10:00 AM', '01:30 PM', '05:15 PM', '09:00 PM'] },
      { movie: createdMovies[4], screen: ambHyderabad.screens[3], timings: ['10:00 AM', '01:30 PM', '05:15 PM', '09:00 PM'] }
    ];

    const seedShowDocs = [];
    for (let dayOffset = 0; dayOffset <= 3; dayOffset += 1) {
      const d = new Date(now);
      d.setDate(now.getDate() + dayOffset);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

      for (const [theatreObj, slots] of [
        [pvrKadapa, pvrSlotMovies],
        [ambHyderabad, ambSlotMovies]
      ]) {
        for (const entry of slots) {
          for (const tStr of entry.timings) {
            const startMinutes = parseTimeToMinutes(tStr);
            if (startMinutes === null) continue;
            seedShowDocs.push({
              movie: entry.movie._id,
              theatre: theatreObj._id,
              screenName: entry.screen,
              date: dateStr,
              showtime: tStr,
              startMinutes,
              endMinutes: startMinutes + (entry.movie.duration || 120) + CLEANING_GAP_MINUTES,
              status: 'scheduled',
              createdBy: admin._id
            });
          }
        }
      }
    }
    const createdSeedShows = await Show.insertMany(seedShowDocs);
    const ramayanaTodayShow = createdSeedShows.find(
      (s) => s.movie.toString() === createdMovies[0]._id.toString() && s.date === todayStr && s.showtime === '06:00 PM' && s.theatre.toString() === pvrKadapa._id.toString()
    );
    const avengersTodayShow = createdSeedShows.find(
      (s) => s.movie.toString() === createdMovies[5]._id.toString() && s.date === todayStr && s.showtime === '06:00 PM' && s.theatre.toString() === pvrKadapa._id.toString()
    );

    // 5. Seed Sample Watchlist Entries
    await Watchlist.insertMany([
      {
        user: alex._id,
        movie: createdMovies[0]._id,
        status: 'watched',
        isFavorite: true,
        personalNotes: 'Must rewatch in IMAX 3D with family.'
      },
      {
        user: alex._id,
        movie: createdMovies[5]._id,
        status: 'plan_to_watch',
        isFavorite: true,
        personalNotes: 'Book opening day IMAX Gold seats!'
      },
      {
        user: maya._id,
        movie: createdMovies[1]._id,
        status: 'watched',
        isFavorite: true,
        personalNotes: 'Heartfelt drama and soulful soundtrack.'
      },
      {
        user: maya._id,
        movie: createdMovies[3]._id,
        status: 'watching',
        isFavorite: false,
        personalNotes: 'Weekend thriller night.'
      }
    ]);

    // 6. Seed Sample Bookings & SeatReservations with exact Theatre Section Pricing (on non-overlapping screens!)
    const seededBookings = await Booking.insertMany([
      {
        user: alex._id,
        movie: createdMovies[0]._id, // Ramayana: Part 1 on Screen 1
        theatreRef: pvrKadapa._id,
        show: ramayanaTodayShow?._id || null,
        theatre: `${pvrKadapa.name}, ${pvrKadapa.city}`,
        screenName: pvrKadapa.screens[0],
        format: 'IMAX',
        showDate: todayStr,
        showtime: '06:00 PM',
        seats: ['E5', 'E6', 'J1'], // 2 Gold (₹350 each) + 1 Couple sofa (₹700 = 2 seats) in IMAX = ₹1,400
        seatDetails: [
          { seat: 'E5', section: 'Gold', seatCount: 1, unitPrice: 350 },
          { seat: 'E6', section: 'Gold', seatCount: 1, unitPrice: 350 },
          { seat: 'J1', section: 'Couple', seatCount: 2, unitPrice: 700 }
        ],
        seatsCount: 4,
        formatSurcharge: 100,
        totalAmount: 1400,
        paymentStatus: 'paid',
        bookingId: 'CV-SEEDIMAX-0001',
        transactionId: 'CV-SEEDIMAX-0001',
        status: 'confirmed'
      },
      {
        user: maya._id,
        movie: createdMovies[5]._id, // Avengers: Doomsday on Screen 2 (non-overlapping!)
        theatreRef: pvrKadapa._id,
        show: avengersTodayShow?._id || null,
        theatre: `${pvrKadapa.name}, ${pvrKadapa.city}`,
        screenName: pvrKadapa.screens[1],
        format: '4DX',
        showDate: todayStr,
        showtime: '06:00 PM',
        seats: ['B3', 'B4', 'F4'], // Non-IMAX: 2 Silver (₹150 each) + 1 Gold (₹250) = ₹550
        seatDetails: [
          { seat: 'B3', section: 'Silver', seatCount: 1, unitPrice: 150 },
          { seat: 'B4', section: 'Silver', seatCount: 1, unitPrice: 150 },
          { seat: 'F4', section: 'Gold', seatCount: 1, unitPrice: 250 }
        ],
        seatsCount: 3,
        formatSurcharge: 0,
        totalAmount: 550,
        paymentStatus: 'paid',
        bookingId: 'CV-SEED4DX0-0002',
        transactionId: 'CV-SEED4DX0-0002',
        status: 'confirmed'
      }
    ]);

    const seatLocks = seededBookings.flatMap((b) =>
      b.seatDetails.map((sd) => ({
        movie: b.movie,
        theatreRef: b.theatreRef,
        theatre: b.theatre,
        showDate: b.showDate,
        showtime: b.showtime,
        format: b.format,
        seat: sd.seat,
        section: sd.section,
        seatCount: sd.seatCount,
        reservationKey: b.bookingId,
        booking: b._id
      }))
    );
    await SeatReservation.insertMany(seatLocks);

    console.log('Seed completed successfully!');
    console.log('--- Seeded Theatres ---');
    console.log(`1. ${pvrKadapa.name}, ${pvrKadapa.city} (${pvrKadapa.totalCapacity} cap)`);
    console.log(`2. ${ambHyderabad.name}, ${ambHyderabad.city} (${ambHyderabad.totalCapacity} cap)`);
    console.log('--- Seeded Accounts ---');
    console.log('Admin: admin@cinevault.com / Admin@123');
    console.log('User 1: alex@cinevault.com / User@123');
    console.log('User 2: maya@cinevault.com / User@123');
    process.exit(0);
  } catch (error) {
    console.error('Seed failed:', error);
    process.exit(1);
  }
};

seedDatabase();
