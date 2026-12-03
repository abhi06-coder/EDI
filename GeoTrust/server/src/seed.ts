import 'dotenv/config';
import bcrypt from 'bcryptjs';
import prisma from './config/database';

async function main() {
  const passwordHash = await bcrypt.hash('Password@123', 12);

  const users = [
    {
      fullName: 'System Administrator',
      email: 'admin@geotrust.gov',
      phone: '+91 9000000001',
      role: 'ADMIN' as const,
    },
    {
      fullName: 'Rajesh Deshmukh',
      email: 'officer@geotrust.gov',
      phone: '+91 9000000002',
      role: 'VERIFICATION_OFFICER' as const,
    },
    {
      fullName: 'Ramesh Patil',
      email: 'citizen@geotrust.gov',
      phone: '+91 9000000003',
      role: 'USER' as const,
    },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { role: u.role, isActive: true },
      create: {
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        passwordHash,
        role: u.role,
        isActive: true,
      },
    });
  }

  // Seed one sample property for the citizen if they have none yet
  const citizen = await prisma.user.findUnique({
    where: { email: 'citizen@geotrust.gov' },
  });

  if (citizen) {
    const existingProps = await prisma.property.count({
      where: { ownerId: citizen.id },
    });

    if (existingProps === 0) {
      await prisma.property.create({
        data: {
          ownerId: citizen.id,
          createdById: citizen.id,
          surveyNumber: '142/A-2',
          propertyType: 'AGRICULTURAL',
          area: 2.5,
          areaUnit: 'ACRES',
          address: 'Plot 142/A-2, Mulshi Road',
          village: 'Pirangut',
          taluka: 'Mulshi',
          district: 'Pune',
          state: 'Maharashtra',
          pincode: '412115',
          latitude: 18.5105,
          longitude: 73.6812,
        },
      });
    }
  }

  console.log('Seeded accounts for ADMIN, VERIFICATION_OFFICER, and USER.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
