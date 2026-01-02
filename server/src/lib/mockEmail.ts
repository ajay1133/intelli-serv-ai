import { prisma } from '../db.js'

export async function sendMockEmail(params: { toEmail: string; subject: string; bodyText: string }) {
  await prisma.mockEmail.create({
    data: {
      toEmail: params.toEmail,
      subject: params.subject,
      bodyText: params.bodyText,
    },
  })
}
