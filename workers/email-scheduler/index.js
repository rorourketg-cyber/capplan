// ── Email templates (embedded) ───────────────────────────────────────────────
const BIZ_EMAIL_1 = "<!DOCTYPE html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Your CapPlan trial has started \u2014 here's what you have access to</title></head>\n<body style=\"margin:0;padding:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;\">\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f0f0f4;padding:32px 16px;\">\n  <tr><td align=\"center\">\n    <table width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;\">\n      <tr><td style=\"background:#1B3F6E;border-radius:4px 4px 0 0;padding:24px 32px;text-align:center;\">\n        <div style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;\">CapPlan</div>\n        <div style=\"font-family:Georgia,serif;font-size:13px;color:rgba(255,255,255,0.65);margin-top:3px;\">Business</div>\n      </td></tr>\n      <tr><td style=\"background:#ffffff;padding:36px 40px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;\">\n<h2 style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a2e;margin:0 0 20px;\">Hi {{first_name}} \u2014 your 14-day trial starts now.</h2>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Thank you for signing up. You have full access to every model in CapPlan Business for the next 14 days \u2014 no credit card required, nothing to cancel if you decide it's not for you.</p>\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f7f7fb;border-left:3px solid #1B3F6E;border-radius:0 4px 4px 0;margin:20px 0;\">\n  <tr><td style=\"padding:16px 20px;\">\n    <p style=\"margin:0 0 6px;font-family:Georgia,serif;font-size:14px;color:#1a1a2e;font-weight:bold;\">What you have access to:</p>\n    <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:14px;color:#444455;\">&#10003; All 13 models in CapPlan Business</p>\n    <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:14px;color:#444455;\">&#10003; Save and revisit your analyses at any time</p>\n    <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:14px;color:#444455;\">&#10003; Ask Bob \u2014 answers to the questions that come up most</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:14px;color:#444455;\">&#10003; Deep Background \u2014 the reference library behind every model</p>\n  </td></tr>\n</table>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">The best place to start is Model 1 \u2014 it's free permanently and gives you a good sense of how the models work. From there, the navigation bar at the top of every page shows all the models available in your trial.</p>\n<p style=\"margin:0 0 20px;\"><a href=\"https://capplan.online/business/us/\" style=\"display:inline-block;background:#1B3F6E;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:4px;font-family:Georgia,serif;font-size:15px;\">Go to your models &#8594;</a></p>\n<hr style=\"border:none;border-top:1px solid #e8e8f0;margin:24px 0;\">\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">If you have questions, just reply to this email. I read every one.</p>\n<p style=\"margin:0;font-family:Georgia,serif;font-size:15px;color:#555566;font-style:italic;\">\u2014 Bob<br>Creator, CapPlan</p></td></tr>\n      <tr><td style=\"background:#f5f5f9;border:1px solid #e0e0e8;border-top:none;border-radius:0 0 4px 4px;padding:20px 40px;text-align:center;\">\n        <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:12px;color:#888899;\">You're receiving this because you signed up for a CapPlan trial.</p>\n        <p style=\"margin:0;font-family:Georgia,serif;font-size:12px;color:#888899;\">CapPlan &nbsp;\u00b7&nbsp; <a href=\"https://capplan.online/unsubscribe?token={{unsubscribe_token}}\" style=\"color:#888899;\">Unsubscribe</a></p>\n      </td></tr>\n    </table>\n  </td></tr>\n</table>\n</body></html>";
const BIZ_EMAIL_2 = "<!DOCTYPE html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>7 days in \u2014 and a subscriber offer worth knowing about</title></head>\n<body style=\"margin:0;padding:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;\">\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f0f0f4;padding:32px 16px;\">\n  <tr><td align=\"center\">\n    <table width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;\">\n      <tr><td style=\"background:#1B3F6E;border-radius:4px 4px 0 0;padding:24px 32px;text-align:center;\">\n        <div style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;\">CapPlan</div>\n        <div style=\"font-family:Georgia,serif;font-size:13px;color:rgba(255,255,255,0.65);margin-top:3px;\">Business</div>\n      </td></tr>\n      <tr><td style=\"background:#ffffff;padding:36px 40px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;\">\n<h2 style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a2e;margin:0 0 20px;\">Hi {{first_name}} \u2014 you're halfway through your trial.</h2>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Seven days down, seven to go. If you've been using the models, you already know what CapPlan can do. If life got in the way and you haven't had a chance to dig in, now is a good time \u2014 your trial is still running and all 13 models are open.</p>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">When you're ready to subscribe, there's an offer available to trial users:</p>\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#fffbf2;border:1px solid #e8c97a;border-radius:4px;margin:20px 0;\">\n  <tr><td style=\"padding:20px 24px;text-align:center;\">\n    <p style=\"margin:0 0 6px;font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#1a1a2e;\">Subscribe during your trial</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#888888;text-decoration:line-through;\">Regular price: $360/year</p>\n    <p style=\"margin:4px 0;font-family:Georgia,serif;font-size:28px;font-weight:bold;color:#c8933a;\">$199/year</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#666677;\">First year only &nbsp;\u00b7&nbsp; Renews at $360/year &nbsp;\u00b7&nbsp; Cancel any time</p>\n  </td></tr>\n</table>\n<p style=\"margin:0 0 20px;\"><a href=\"https://capplan.online/subscribe?offer=trial&suite=business\" style=\"display:inline-block;background:#c8933a;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:4px;font-family:Georgia,serif;font-size:15px;\">Subscribe now \u2014 save $161 &#8594;</a></p>\n<hr style=\"border:none;border-top:1px solid #e8e8f0;margin:24px 0;\">\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\"><strong>Also available for Business subscribers:</strong> add CapPlan Personal for $97/year \u2014 the same rigour applied to your own financial decisions. <a href=\"https://capplan.online/subscribe?offer=bundle\" style=\"color:#1B3F6E;\">See the bundle &#8594;</a></p>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">The offer is available until your trial ends on {{trial_end_date}}. After that, the regular price applies.</p>\n<p style=\"margin:0;font-family:Georgia,serif;font-size:15px;color:#555566;font-style:italic;\">\u2014 Bob</p></td></tr>\n      <tr><td style=\"background:#f5f5f9;border:1px solid #e0e0e8;border-top:none;border-radius:0 0 4px 4px;padding:20px 40px;text-align:center;\">\n        <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:12px;color:#888899;\">You're receiving this because you signed up for a CapPlan trial.</p>\n        <p style=\"margin:0;font-family:Georgia,serif;font-size:12px;color:#888899;\">CapPlan &nbsp;\u00b7&nbsp; <a href=\"https://capplan.online/unsubscribe?token={{unsubscribe_token}}\" style=\"color:#888899;\">Unsubscribe</a></p>\n      </td></tr>\n    </table>\n  </td></tr>\n</table>\n</body></html>";
const BIZ_EMAIL_3 = "<!DOCTYPE html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>2 days left on your CapPlan trial \u2014 and your discount</title></head>\n<body style=\"margin:0;padding:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;\">\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f0f0f4;padding:32px 16px;\">\n  <tr><td align=\"center\">\n    <table width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;\">\n      <tr><td style=\"background:#1B3F6E;border-radius:4px 4px 0 0;padding:24px 32px;text-align:center;\">\n        <div style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;\">CapPlan</div>\n        <div style=\"font-family:Georgia,serif;font-size:13px;color:rgba(255,255,255,0.65);margin-top:3px;\">Business</div>\n      </td></tr>\n      <tr><td style=\"background:#ffffff;padding:36px 40px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;\">\n<p style=\"margin:0 0 16px;\"><span style=\"display:inline-block;background:#fff3e0;border:1px solid #f0a830;border-radius:20px;padding:4px 14px;font-family:Georgia,serif;font-size:13px;font-weight:bold;color:#a06010;\">&#8987; 2 days remaining</span></p>\n<h2 style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a2e;margin:0 0 20px;\">Your trial \u2014 and the subscriber discount \u2014 end on {{trial_end_date}}.</h2>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Your CapPlan trial expires in 2 days. So does the offer to subscribe at the reduced rate. After {{trial_end_date}}, access to your models is paused until you subscribe at the regular price.</p>\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#fffbf2;border:1px solid #e8c97a;border-radius:4px;margin:20px 0;\">\n  <tr><td style=\"padding:20px 24px;text-align:center;\">\n    <p style=\"margin:0 0 6px;font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#1a1a2e;\">Last chance \u2014 trial subscriber price</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#888888;text-decoration:line-through;\">Regular price: $360/year</p>\n    <p style=\"margin:4px 0;font-family:Georgia,serif;font-size:28px;font-weight:bold;color:#c8933a;\">$199/year</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#666677;\">First year &nbsp;\u00b7&nbsp; Then $360/year &nbsp;\u00b7&nbsp; Cancel any time</p>\n  </td></tr>\n</table>\n<p style=\"margin:0 0 20px;\"><a href=\"https://capplan.online/subscribe?offer=trial&suite=business\" style=\"display:inline-block;background:#c8933a;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:4px;font-family:Georgia,serif;font-size:15px;\">Subscribe before {{trial_end_date}} &#8594;</a></p>\n<hr style=\"border:none;border-top:1px solid #e8e8f0;margin:24px 0;\">\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">If the timing isn't right, you can subscribe later at the regular price. Your account stays active and your saved analyses are kept.</p>\n<p style=\"margin:0;font-family:Georgia,serif;font-size:15px;color:#555566;font-style:italic;\">\u2014 Bob</p></td></tr>\n      <tr><td style=\"background:#f5f5f9;border:1px solid #e0e0e8;border-top:none;border-radius:0 0 4px 4px;padding:20px 40px;text-align:center;\">\n        <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:12px;color:#888899;\">You're receiving this because you signed up for a CapPlan trial.</p>\n        <p style=\"margin:0;font-family:Georgia,serif;font-size:12px;color:#888899;\">CapPlan &nbsp;\u00b7&nbsp; <a href=\"https://capplan.online/unsubscribe?token={{unsubscribe_token}}\" style=\"color:#888899;\">Unsubscribe</a></p>\n      </td></tr>\n    </table>\n  </td></tr>\n</table>\n</body></html>";
const BIZ_EMAIL_4 = "<!DOCTYPE html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Your CapPlan trial has ended</title></head>\n<body style=\"margin:0;padding:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;\">\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f0f0f4;padding:32px 16px;\">\n  <tr><td align=\"center\">\n    <table width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;\">\n      <tr><td style=\"background:#1B3F6E;border-radius:4px 4px 0 0;padding:24px 32px;text-align:center;\">\n        <div style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;\">CapPlan</div>\n        <div style=\"font-family:Georgia,serif;font-size:13px;color:rgba(255,255,255,0.65);margin-top:3px;\">Business</div>\n      </td></tr>\n      <tr><td style=\"background:#ffffff;padding:36px 40px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;\">\n<h2 style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a2e;margin:0 0 20px;\">Hi {{first_name}} \u2014 your 14-day trial has ended.</h2>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Your trial access to CapPlan Business expired today. The models are paused for now \u2014 but your account and any analyses you saved are still there.</p>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">To restore access, subscribe at the regular annual rate:</p>\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#fffbf2;border:1px solid #e8c97a;border-radius:4px;margin:20px 0;\">\n  <tr><td style=\"padding:20px 24px;text-align:center;\">\n    <p style=\"margin:0 0 6px;font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#1a1a2e;\">CapPlan Business</p>\n    <p style=\"margin:4px 0;font-family:Georgia,serif;font-size:28px;font-weight:bold;color:#1B3F6E;\">$360/year</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#666677;\">Full access to all 13 models &nbsp;\u00b7&nbsp; Cancel any time</p>\n  </td></tr>\n</table>\n<p style=\"margin:0 0 20px;\"><a href=\"https://capplan.online/subscribe?suite=business\" style=\"display:inline-block;background:#1B3F6E;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:4px;font-family:Georgia,serif;font-size:15px;\">Subscribe and restore access &#8594;</a></p>\n<hr style=\"border:none;border-top:1px solid #e8e8f0;margin:24px 0;\">\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Not ready yet? Asset Purchase Analysis remains free permanently. You can use it any time without a subscription.</p>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">If you have any questions about whether CapPlan is right for your situation, just reply to this email.</p>\n<p style=\"margin:0;font-family:Georgia,serif;font-size:15px;color:#555566;font-style:italic;\">\u2014 Bob</p></td></tr>\n      <tr><td style=\"background:#f5f5f9;border:1px solid #e0e0e8;border-top:none;border-radius:0 0 4px 4px;padding:20px 40px;text-align:center;\">\n        <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:12px;color:#888899;\">You're receiving this because you signed up for a CapPlan trial.</p>\n        <p style=\"margin:0;font-family:Georgia,serif;font-size:12px;color:#888899;\">CapPlan &nbsp;\u00b7&nbsp; <a href=\"https://capplan.online/unsubscribe?token={{unsubscribe_token}}\" style=\"color:#888899;\">Unsubscribe</a></p>\n      </td></tr>\n    </table>\n  </td></tr>\n</table>\n</body></html>";
const PER_EMAIL_1 = "<!DOCTYPE html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Your CapPlan trial has started \u2014 here's what you have access to</title></head>\n<body style=\"margin:0;padding:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;\">\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f0f0f4;padding:32px 16px;\">\n  <tr><td align=\"center\">\n    <table width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;\">\n      <tr><td style=\"background:#2d6a4f;border-radius:4px 4px 0 0;padding:24px 32px;text-align:center;\">\n        <div style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;\">CapPlan</div>\n        <div style=\"font-family:Georgia,serif;font-size:13px;color:rgba(255,255,255,0.65);margin-top:3px;\">Personal</div>\n      </td></tr>\n      <tr><td style=\"background:#ffffff;padding:36px 40px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;\">\n<h2 style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a2e;margin:0 0 20px;\">Hi {{first_name}} \u2014 your 14-day trial starts now.</h2>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Thank you for signing up. You have full access to every model in CapPlan Personal for the next 14 days \u2014 no credit card required, nothing to cancel if you decide it's not for you.</p>\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f7f7fb;border-left:3px solid #2d6a4f;border-radius:0 4px 4px 0;margin:20px 0;\">\n  <tr><td style=\"padding:16px 20px;\">\n    <p style=\"margin:0 0 6px;font-family:Georgia,serif;font-size:14px;color:#1a1a2e;font-weight:bold;\">What you have access to:</p>\n    <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:14px;color:#444455;\">&#10003; All 9 models in CapPlan Personal</p>\n    <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:14px;color:#444455;\">&#10003; Save and revisit your analyses at any time</p>\n    <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:14px;color:#444455;\">&#10003; Ask Bob \u2014 answers to the questions that come up most</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:14px;color:#444455;\">&#10003; Deep Background \u2014 the reference library behind every model</p>\n  </td></tr>\n</table>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">The best place to start is Model 1 \u2014 it's free permanently and gives you a good sense of how the models work. From there, the navigation bar at the top of every page shows all the models available in your trial.</p>\n<p style=\"margin:0 0 20px;\"><a href=\"https://capplan.online/personal/\" style=\"display:inline-block;background:#2d6a4f;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:4px;font-family:Georgia,serif;font-size:15px;\">Go to your models &#8594;</a></p>\n<hr style=\"border:none;border-top:1px solid #e8e8f0;margin:24px 0;\">\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">If you have questions, just reply to this email. I read every one.</p>\n<p style=\"margin:0;font-family:Georgia,serif;font-size:15px;color:#555566;font-style:italic;\">\u2014 Bob<br>Creator, CapPlan</p></td></tr>\n      <tr><td style=\"background:#f5f5f9;border:1px solid #e0e0e8;border-top:none;border-radius:0 0 4px 4px;padding:20px 40px;text-align:center;\">\n        <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:12px;color:#888899;\">You're receiving this because you signed up for a CapPlan trial.</p>\n        <p style=\"margin:0;font-family:Georgia,serif;font-size:12px;color:#888899;\">CapPlan &nbsp;\u00b7&nbsp; <a href=\"https://capplan.online/unsubscribe?token={{unsubscribe_token}}\" style=\"color:#888899;\">Unsubscribe</a></p>\n      </td></tr>\n    </table>\n  </td></tr>\n</table>\n</body></html>";
const PER_EMAIL_2 = "<!DOCTYPE html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>7 days in \u2014 and a subscriber offer worth knowing about</title></head>\n<body style=\"margin:0;padding:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;\">\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f0f0f4;padding:32px 16px;\">\n  <tr><td align=\"center\">\n    <table width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;\">\n      <tr><td style=\"background:#2d6a4f;border-radius:4px 4px 0 0;padding:24px 32px;text-align:center;\">\n        <div style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;\">CapPlan</div>\n        <div style=\"font-family:Georgia,serif;font-size:13px;color:rgba(255,255,255,0.65);margin-top:3px;\">Personal</div>\n      </td></tr>\n      <tr><td style=\"background:#ffffff;padding:36px 40px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;\">\n<h2 style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a2e;margin:0 0 20px;\">Hi {{first_name}} \u2014 you're halfway through your trial.</h2>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Seven days down, seven to go. If you've been using the models, you already know what CapPlan can do. If life got in the way and you haven't had a chance to dig in, now is a good time \u2014 your trial is still running and all 9 models are open.</p>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">When you're ready to subscribe, there's an offer available to trial users:</p>\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#fffbf2;border:1px solid #e8c97a;border-radius:4px;margin:20px 0;\">\n  <tr><td style=\"padding:20px 24px;text-align:center;\">\n    <p style=\"margin:0 0 6px;font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#1a1a2e;\">Subscribe during your trial</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#888888;text-decoration:line-through;\">Regular price: $120/year</p>\n    <p style=\"margin:4px 0;font-family:Georgia,serif;font-size:28px;font-weight:bold;color:#c8933a;\">$52/year</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#666677;\">First year only &nbsp;\u00b7&nbsp; Renews at $120/year &nbsp;\u00b7&nbsp; Cancel any time</p>\n  </td></tr>\n</table>\n<p style=\"margin:0 0 20px;\"><a href=\"https://capplan.online/subscribe?offer=trial&suite=personal\" style=\"display:inline-block;background:#c8933a;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:4px;font-family:Georgia,serif;font-size:15px;\">Subscribe now \u2014 save $68 &#8594;</a></p>\n<hr style=\"border:none;border-top:1px solid #e8e8f0;margin:24px 0;\">\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">The offer is available until your trial ends on {{trial_end_date}}. After that, the regular price applies.</p>\n<p style=\"margin:0;font-family:Georgia,serif;font-size:15px;color:#555566;font-style:italic;\">\u2014 Bob</p></td></tr>\n      <tr><td style=\"background:#f5f5f9;border:1px solid #e0e0e8;border-top:none;border-radius:0 0 4px 4px;padding:20px 40px;text-align:center;\">\n        <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:12px;color:#888899;\">You're receiving this because you signed up for a CapPlan trial.</p>\n        <p style=\"margin:0;font-family:Georgia,serif;font-size:12px;color:#888899;\">CapPlan &nbsp;\u00b7&nbsp; <a href=\"https://capplan.online/unsubscribe?token={{unsubscribe_token}}\" style=\"color:#888899;\">Unsubscribe</a></p>\n      </td></tr>\n    </table>\n  </td></tr>\n</table>\n</body></html>";
const PER_EMAIL_3 = "<!DOCTYPE html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>2 days left on your CapPlan trial \u2014 and your discount</title></head>\n<body style=\"margin:0;padding:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;\">\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f0f0f4;padding:32px 16px;\">\n  <tr><td align=\"center\">\n    <table width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;\">\n      <tr><td style=\"background:#2d6a4f;border-radius:4px 4px 0 0;padding:24px 32px;text-align:center;\">\n        <div style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;\">CapPlan</div>\n        <div style=\"font-family:Georgia,serif;font-size:13px;color:rgba(255,255,255,0.65);margin-top:3px;\">Personal</div>\n      </td></tr>\n      <tr><td style=\"background:#ffffff;padding:36px 40px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;\">\n<p style=\"margin:0 0 16px;\"><span style=\"display:inline-block;background:#fff3e0;border:1px solid #f0a830;border-radius:20px;padding:4px 14px;font-family:Georgia,serif;font-size:13px;font-weight:bold;color:#a06010;\">&#8987; 2 days remaining</span></p>\n<h2 style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a2e;margin:0 0 20px;\">Your trial \u2014 and the subscriber discount \u2014 end on {{trial_end_date}}.</h2>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Your CapPlan trial expires in 2 days. So does the offer to subscribe at the reduced rate. After {{trial_end_date}}, access to your models is paused until you subscribe at the regular price.</p>\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#fffbf2;border:1px solid #e8c97a;border-radius:4px;margin:20px 0;\">\n  <tr><td style=\"padding:20px 24px;text-align:center;\">\n    <p style=\"margin:0 0 6px;font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#1a1a2e;\">Last chance \u2014 trial subscriber price</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#888888;text-decoration:line-through;\">Regular price: $120/year</p>\n    <p style=\"margin:4px 0;font-family:Georgia,serif;font-size:28px;font-weight:bold;color:#c8933a;\">$52/year</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#666677;\">First year &nbsp;\u00b7&nbsp; Then $120/year &nbsp;\u00b7&nbsp; Cancel any time</p>\n  </td></tr>\n</table>\n<p style=\"margin:0 0 20px;\"><a href=\"https://capplan.online/subscribe?offer=trial&suite=personal\" style=\"display:inline-block;background:#c8933a;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:4px;font-family:Georgia,serif;font-size:15px;\">Subscribe before {{trial_end_date}} &#8594;</a></p>\n<hr style=\"border:none;border-top:1px solid #e8e8f0;margin:24px 0;\">\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">If the timing isn't right, you can subscribe later at the regular price. Your account stays active and your saved analyses are kept.</p>\n<p style=\"margin:0;font-family:Georgia,serif;font-size:15px;color:#555566;font-style:italic;\">\u2014 Bob</p></td></tr>\n      <tr><td style=\"background:#f5f5f9;border:1px solid #e0e0e8;border-top:none;border-radius:0 0 4px 4px;padding:20px 40px;text-align:center;\">\n        <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:12px;color:#888899;\">You're receiving this because you signed up for a CapPlan trial.</p>\n        <p style=\"margin:0;font-family:Georgia,serif;font-size:12px;color:#888899;\">CapPlan &nbsp;\u00b7&nbsp; <a href=\"https://capplan.online/unsubscribe?token={{unsubscribe_token}}\" style=\"color:#888899;\">Unsubscribe</a></p>\n      </td></tr>\n    </table>\n  </td></tr>\n</table>\n</body></html>";
const PER_EMAIL_4 = "<!DOCTYPE html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Your CapPlan trial has ended</title></head>\n<body style=\"margin:0;padding:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;\">\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f0f0f4;padding:32px 16px;\">\n  <tr><td align=\"center\">\n    <table width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;\">\n      <tr><td style=\"background:#2d6a4f;border-radius:4px 4px 0 0;padding:24px 32px;text-align:center;\">\n        <div style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;\">CapPlan</div>\n        <div style=\"font-family:Georgia,serif;font-size:13px;color:rgba(255,255,255,0.65);margin-top:3px;\">Personal</div>\n      </td></tr>\n      <tr><td style=\"background:#ffffff;padding:36px 40px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;\">\n<h2 style=\"font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a2e;margin:0 0 20px;\">Hi {{first_name}} \u2014 your 14-day trial has ended.</h2>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Your trial access to CapPlan Personal expired today. The models are paused for now \u2014 but your account and any analyses you saved are still there.</p>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">To restore access, subscribe at the regular annual rate:</p>\n<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#fffbf2;border:1px solid #e8c97a;border-radius:4px;margin:20px 0;\">\n  <tr><td style=\"padding:20px 24px;text-align:center;\">\n    <p style=\"margin:0 0 6px;font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#1a1a2e;\">CapPlan Personal</p>\n    <p style=\"margin:4px 0;font-family:Georgia,serif;font-size:28px;font-weight:bold;color:#2d6a4f;\">$120/year</p>\n    <p style=\"margin:0;font-family:Georgia,serif;font-size:13px;color:#666677;\">Full access to all 9 models &nbsp;\u00b7&nbsp; Cancel any time</p>\n  </td></tr>\n</table>\n<p style=\"margin:0 0 20px;\"><a href=\"https://capplan.online/subscribe?suite=personal\" style=\"display:inline-block;background:#2d6a4f;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:4px;font-family:Georgia,serif;font-size:15px;\">Subscribe and restore access &#8594;</a></p>\n<hr style=\"border:none;border-top:1px solid #e8e8f0;margin:24px 0;\">\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">Not ready yet? Should I Buy This? remains free permanently. You can use it any time without a subscription.</p>\n<p style=\"margin:0 0 16px;color:#333344;font-size:15px;line-height:1.7;\">If you have any questions about whether CapPlan is right for your situation, just reply to this email.</p>\n<p style=\"margin:0;font-family:Georgia,serif;font-size:15px;color:#555566;font-style:italic;\">\u2014 Bob</p></td></tr>\n      <tr><td style=\"background:#f5f5f9;border:1px solid #e0e0e8;border-top:none;border-radius:0 0 4px 4px;padding:20px 40px;text-align:center;\">\n        <p style=\"margin:0 0 4px;font-family:Georgia,serif;font-size:12px;color:#888899;\">You're receiving this because you signed up for a CapPlan trial.</p>\n        <p style=\"margin:0;font-family:Georgia,serif;font-size:12px;color:#888899;\">CapPlan &nbsp;\u00b7&nbsp; <a href=\"https://capplan.online/unsubscribe?token={{unsubscribe_token}}\" style=\"color:#888899;\">Unsubscribe</a></p>\n      </td></tr>\n    </table>\n  </td></tr>\n</table>\n</body></html>";

/**
 * CapPlan — Email Scheduler Worker
 *
 * Runs on two triggers:
 *   1. Scheduled (cron) — daily at 8am UTC, sends Day 7/12/14 emails
 *   2. HTTP POST /api/email/welcome — sends Day 0 welcome email on signup
 *
 * Required Worker secrets:
 *   RESEND_API_KEY       — Resend API key
 *   SUPABASE_URL         — Supabase project URL
 *   SUPABASE_SERVICE_KEY — Supabase service-role key
 *
 * Required Worker env vars (set in wrangler.toml or dashboard):
 *   FROM_EMAIL  = "CapPlan <noreply@capplan.online>"
 *   REPLY_TO    = "capplan.online@gmail.com"
 */

const EMAIL_DAYS = [7, 12, 14];

export default {

  // ── HTTP handler (Day 0 welcome, triggered on signup) ──────────────────────
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/api/email/welcome') {
      let body;
      try { body = await request.json(); } catch {
        return json({ error: 'Invalid JSON' }, 400);
      }
      const { user_id, first_name, email, suite, trial_end_date } = body;
      if (!user_id || !email || !suite) {
        return json({ error: 'Missing required fields: user_id, email, suite' }, 400);
      }

      const templateFile = suite === 'personal'
        ? 'Personal_Email_1_Day0_Welcome.html'
        : 'Biz_Email_1_Day0_Welcome.html';

      const subject = suite === 'personal'
        ? 'Your CapPlan trial has started — here\'s what you have access to'
        : 'Your CapPlan trial has started — here\'s what you have access to';

      const html = buildEmail(env, templateFile, {
        first_name: first_name || 'there',
        trial_end_date: trial_end_date || '',
      });

      await sendEmail(env, { to: email, subject, html });
      await markEmailSent(env, user_id, suite, 0);

      return json({ sent: true });
    }

    return json({ error: 'Not found' }, 404);
  },

  // ── Scheduled handler (Days 7, 12, 14) ────────────────────────────────────
  async scheduled(event, env) {
    const today = new Date();

    for (const day of EMAIL_DAYS) {
      // Find trials that started exactly `day` days ago and haven't had this email sent
      const rows = await supabaseFindTrialsAtDay(env, day);
      console.log(`Day ${day}: found ${rows.length} trial(s)`);

      for (const row of rows) {
        try {
          await sendTrialEmail(env, row, day);
          await markEmailSent(env, row.user_id, row.suite, day);
          console.log(`Sent day-${day} email to user ${row.user_id} (${row.suite})`);
        } catch (err) {
          console.error(`Failed day-${day} email for ${row.user_id}:`, err.message);
        }
      }
    }
  },
};

// ── Email dispatch ────────────────────────────────────────────────────────────

async function sendTrialEmail(env, row, day) {
  const suite = row.suite;
  const isPersonal = suite === 'personal';

  const templates = {
    7:  isPersonal ? 'Personal_Email_2_Day7_MidTrial.html'  : 'Biz_Email_2_Day7_MidTrial.html',
    12: isPersonal ? 'Personal_Email_3_Day12_Urgency.html'  : 'Biz_Email_3_Day12_Urgency.html',
    14: isPersonal ? 'Personal_Email_4_Day14_Expiry.html'   : 'Biz_Email_4_Day14_Expiry.html',
  };

  const subjects = {
    7:  '7 days in — and a subscriber offer worth knowing about',
    12: '2 days left on your CapPlan trial — and your discount',
    14: 'Your CapPlan trial has ended',
  };

  const trialEndDate = row.trial_end
    ? new Date(row.trial_end).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    : '';

  const html = buildEmail(env, templates[day], {
    first_name:      row.first_name || 'there',
    trial_end_date:  trialEndDate,
  });

  await sendEmail(env, {
    to:      row.email,
    subject: subjects[day],
    html,
  });
}

// ── Template renderer ─────────────────────────────────────────────────────────

const TEMPLATES = {
  'Biz_Email_1_Day0_Welcome.html':       BIZ_EMAIL_1,
  'Biz_Email_2_Day7_MidTrial.html':      BIZ_EMAIL_2,
  'Biz_Email_3_Day12_Urgency.html':      BIZ_EMAIL_3,
  'Biz_Email_4_Day14_Expiry.html':       BIZ_EMAIL_4,
  'Personal_Email_1_Day0_Welcome.html':  PER_EMAIL_1,
  'Personal_Email_2_Day7_MidTrial.html': PER_EMAIL_2,
  'Personal_Email_3_Day12_Urgency.html': PER_EMAIL_3,
  'Personal_Email_4_Day14_Expiry.html':  PER_EMAIL_4,
};

function buildEmail(env, templateName, vars) {
  let html = TEMPLATES[templateName] || '';
  for (const [key, value] of Object.entries(vars)) {
    html = html.replaceAll(`{{${key}}}`, value);
  }
  return html;
}

// ── Resend API ────────────────────────────────────────────────────────────────

async function sendEmail(env, { to, subject, html }) {
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({
      from:     env.FROM_EMAIL || 'CapPlan <noreply@capplan.online>',
      reply_to: env.REPLY_TO  || 'capplan.online@gmail.com',
      to:       [to],
      subject,
      html,
    }),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Resend error ${resp.status}: ${text}`);
  }
  return resp.json();
}

// ── Supabase helpers ──────────────────────────────────────────────────────────

function supaHeaders(env) {
  return {
    'apikey':        env.SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${env.SUPABASE_SERVICE_KEY}`,
    'Content-Type':  'application/json',
  };
}

async function supabaseFindTrialsAtDay(env, day) {
  // Find subscriptions in trial state where trial started exactly `day` days ago
  // and the email for that day has not been sent yet
  const targetDate = new Date();
  targetDate.setUTCDate(targetDate.getUTCDate() - day);
  const dateStr = targetDate.toISOString().split('T')[0]; // YYYY-MM-DD

  const emailSentCol = `email_day_${day}_sent`;

  const url = `${env.SUPABASE_URL}/rest/v1/subscriptions`
    + `?state=eq.trial_active`
    + `&trial_start=gte.${dateStr}T00:00:00Z`
    + `&trial_start=lte.${dateStr}T23:59:59Z`
    + `&${emailSentCol}=eq.false`
    + `&select=user_id,suite,email,first_name,trial_end,trial_start`;

  const resp = await fetch(url, { headers: supaHeaders(env) });
  if (!resp.ok) return [];
  return resp.json();
}

async function markEmailSent(env, userId, suite, day) {
  const col = day === 0 ? 'email_day_0_sent' : `email_day_${day}_sent`;
  const url = `${env.SUPABASE_URL}/rest/v1/subscriptions`
    + `?user_id=eq.${encodeURIComponent(userId)}`
    + `&suite=eq.${encodeURIComponent(suite)}`;

  await fetch(url, {
    method: 'PATCH',
    headers: { ...supaHeaders(env), Prefer: 'return=minimal' },
    body: JSON.stringify({ [col]: true }),
  });
}

// ── Utility ───────────────────────────────────────────────────────────────────

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
