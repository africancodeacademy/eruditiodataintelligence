(() => {
  const width = 595.56;
  const height = 842.04;
  const questions = {
    preMoney: [
      'When you don’t have the things you want, you don’t have quality of life, your standards of living are compromised – so always buy the things you want and desire.',
      'Keep your money safe by locking it in a cupboard and making sure that you are the only one with a key.',
      'Whenever you see a sale – buy something! This will help you save money over the long run.',
      'To help you save money, make a shopping list of the things you need, and take enough money with you to buy items that might be on sale.',
      'Going from shop to shop comparing prices wastes time and creates the risk that the items you wanted to buy will be sold out by the time you return.',
      'Having a monthly budget is just a theory – the most important thing that will help you work wisely with your money is to know what you want to buy.',
      'It’s difficult to save money monthly when you only have a small amount like R20 left at the end of the month.',
      'It is important to pay all your accounts on time, except when you can see that you are running short of money.',
      'It is not necessary for you to know what your credit report says about you.',
      'If you have accounts and you have skipped some payments, it is not important to contact your creditors and make an arrangement to catch up.'
    ],
    preCredit: [
      'It is useful to have access to credit in times of unforeseen emergencies, family crisis, unexpected illness etc.',
      'If you are using credit, it is absolutely critical that you pay the due amount in full each month.',
      'Credit products allow us the benefit of having large items such as homes, cars, and appliances immediately, even though we are still paying for them.',
      'You don’t need to understand the terms and conditions in the credit agreement so that you can fully understand your responsibilities.',
      'The National Credit Act ensures that all credit providers lend in a responsible way, protecting consumers and preventing consumers from borrowing more than they can repay.',
      'is good to use credit to buy things that you want when you don’t have enough cash to afford it.'
    ],
    postMoney: [
      'I will budget so that I can see what I can afford to do with my money.',
      'I think a bank account will help me keep my money safe.',
      'I will avoid buying things on account just because I can.',
      'I will make sure that I really need something before I buy it.',
      'I will open a bank account and learn how to use it.',
      'I will work towards achieving my goals by controlling the way I spend my money.',
      'I will save money every month, even if it is just a little for a brighter future.',
      'I will pay all my bills, on time, every month.',
      'I will ask for my free credit report every year.',
      'If I am unable to pay my bills, I will immediately speak to my creditors.'
    ],
    postCredit: [
      'I find it useful to have access to credit in times of unforeseen emergencies like a family crisis.',
      'I pay the amount due on my credit in full each month.',
      'I get large items like appliances immediately, even though I am still paying for them via credit.',
      'I don’t need to understand my responsibilities that are listed in a credit agreement.',
      'I am protected by the National Credit Act and it helps me from borrowing more than what I can repay.',
      'I will use credit wisely.'
    ],
    ratings: [
      'Did the activities help you to understand how to manage your money better?',
      'Did the story make the learning more interesting?',
      'Did you learn lots of new information?',
      'Will the information help you to manage your money better in the future?',
      'What is your overall impression about the way your facilitator ran the session?'
    ]
  };

  const position = (element, x, y, w, h) => {
    element.style.left = `${x / width * 100}%`;
    element.style.top = `${y / height * 100}%`;
    element.style.width = `${w / width * 100}%`;
    element.style.height = `${h / height * 100}%`;
  };

  const input = (page, type, name, label, box, value) => {
    const field = document.createElement('input');
    field.type = type;
    field.name = name;
    field.setAttribute('aria-label', label);
    field.className = type === 'radio' ? 'bubomi-choice' : 'bubomi-text';
    if (value) field.value = value;
    position(field, ...box);
    page.append(field);
    return field;
  };

  const choices = (page, group, title, boundaries, columns, labels) => {
    questions[group].forEach((question, row) => {
      columns.forEach((column, index) => {
        input(page, 'radio', `${group}-${row + 1}`, `${title}, question ${row + 1}: ${question} ${labels[index]}`,
          [column[0] + 1, boundaries[row] + 1, column[1] - column[0] - 2, boundaries[row + 1] - boundaries[row] - 2], labels[index]);
      });
    });
  };

  window.createBubomiAssessment = () => {
    const form = document.createElement('form');
    form.className = 'bubomi-form';
    form.setAttribute('aria-label', 'Bubomi pre and post assessment');
    form.addEventListener('submit', event => event.preventDefault());
    const clearChoice = choice => {
      choice.checked = false;
      choice.dispatchEvent(new Event('input', { bubbles: true }));
      choice.dispatchEvent(new Event('change', { bubbles: true }));
    };
    form.addEventListener('pointerdown', event => {
      const choice = event.target;
      if (!choice.matches('.bubomi-choice')) return;
      choice.dataset.wasChecked = choice.checked ? 'true' : 'false';
    });
    form.addEventListener('click', event => {
      const choice = event.target;
      if (!choice.matches('.bubomi-choice')) return;
      if (choice.dataset.wasChecked === 'true') clearChoice(choice);
      delete choice.dataset.wasChecked;
    });
    form.addEventListener('keydown', event => {
      if (event.key !== ' ' || event.repeat || !event.target.matches('.bubomi-choice') || !event.target.checked) return;
      event.preventDefault();
      clearChoice(event.target);
    });
    const pages = [1, 2].map(number => {
      const page = document.createElement('div');
      page.className = 'bubomi-page';
      const background = document.createElement('img');
      background.className = 'bubomi-page-background';
      background.src = `/bubomi-assessment/page-${number}.svg`;
      background.alt = '';
      background.draggable = false;
      page.append(background);
      form.append(page);
      return page;
    });

    const registrationBackground = document.createElement('div');
    registrationBackground.className = 'bubomi-registration-background';
    registrationBackground.setAttribute('aria-hidden', 'true');
    position(registrationBackground, 107.5, 93.3, 185.4, 60.3);
    pages[0].append(registrationBackground);

    [
      input(pages[0], 'text', 'name', 'Registration: Name', [108.8, 94.2, 182.5, 16]),
      input(pages[0], 'text', 'surname', 'Registration: Surname', [108.8, 113.8, 182.5, 16]),
      input(pages[0], 'text', 'id-number', 'Registration: ID number', [108.8, 133.4, 182.5, 16])
    ].forEach(field => { field.className += ' bubomi-registration-field'; });
    input(pages[0], 'date', 'date', 'Registration: Date', [360.5, 95.8, 182, 16]);
    input(pages[0], 'text', 'signature', 'Registration: Signature (typed)', [360.5, 115.8, 182, 35]);
    const signatureImage = document.createElement('img');
    signatureImage.className = 'bubomi-signature-image';
    signatureImage.alt = 'Uploaded signature';
    signatureImage.hidden = true;
    position(signatureImage, 360.5, 115.8, 182, 35);
    pages[0].append(signatureImage);

    const binary = [[463.4, 513], [513, 561.4]];
    choices(pages[0], 'preMoney', 'Pre-assessment: Working wisely with my money', [274.2,298.4,315,338.6,362.1,385.6,409.1,425.8,442.6,459.4,482.9], binary, ['Agree', 'Disagree']);
    choices(pages[0], 'preCredit', 'Pre-assessment: Using credit wisely', [566.6,582.4,599.1,622.7,646.1,669.6,686.4], binary, ['True', 'False']);
    choices(pages[1], 'postMoney', 'Post-assessment: Working wisely with my money', [118.1,133.5,150.1,166.8,183.5,200.2,217,233.7,250.4,267,283.8], binary, ['Agree', 'Disagree']);
    choices(pages[1], 'postCredit', 'Post-assessment: Using credit wisely', [367.2,383.2,400,416.7,433.4,450.1,466.8], binary, ['True', 'False']);
    const ratingRows = [586.6,627.9,669.2,703.7,745.1,786.4];
    choices(pages[1], 'ratings', 'Course rating', ratingRows, [[204.3,254],[254,302.4],[302.4,351],[351,399.4],[399.4,447.9]], ['1', '2', '3', '4', '5']);
    questions.ratings.forEach((question, row) => {
      const field = document.createElement('textarea');
      field.name = `rating-comment-${row + 1}`;
      field.className = 'bubomi-text bubomi-comment';
      field.setAttribute('aria-label', `Course rating comment for ${question}`);
      position(field, 449, ratingRows[row] + 1, 111, ratingRows[row + 1] - ratingRows[row] - 2);
      pages[1].append(field);
    });
    return form;
  };
})();
