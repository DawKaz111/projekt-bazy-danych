import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const roles = ["Widz", "Gracz", "Trener", "Organizator", "Administrator"];

  for (const nazwa_roli of roles) {
    await prisma.role.upsert({
      where: { nazwa_roli },
      update: {},
      create: { nazwa_roli },
    });
  }

  console.log("Role dodane.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });