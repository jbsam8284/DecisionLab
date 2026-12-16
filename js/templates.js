/* DecisionLab ready-made templates.
   Each template sets out criteria with a sensible starting importance.
   The option names and values are examples only, for the user to replace. */
(function (root) {
  'use strict';

  function c(name, unit, dir, weight) { return { name: name, unit: unit, dir: dir, weight: weight }; }

  root.DLTemplates = [
    {
      id: 'laptop', title: 'Laptop', mark: '⌨',
      blurb: 'Price, performance, battery, weight and warranty.',
      criteria: [
        c('Price', '₹', 'min', 30),
        c('Performance', 'score /10', 'max', 25),
        c('Battery life', 'hours', 'max', 20),
        c('Weight', 'kg', 'min', 15),
        c('Warranty', 'years', 'max', 10)
      ],
      options: ['Laptop A', 'Laptop B', 'Laptop C'],
      values: [
        [45000, 7, 6, 1.8, 1],
        [60000, 9, 8, 1.5, 2],
        [55000, 8, 10, 1.3, 1]
      ]
    },
    {
      id: 'car', title: 'Car or scooter', mark: '⛯',
      blurb: 'On-road price, mileage, safety, space and running cost.',
      criteria: [
        c('On-road price', '₹ lakh', 'min', 30),
        c('Mileage', 'km per litre', 'max', 20),
        c('Safety rating', 'stars /5', 'max', 25),
        c('Boot space', 'litres', 'max', 10),
        c('Yearly service cost', '₹', 'min', 15)
      ],
      options: ['Car A', 'Car B', 'Car C'],
      values: [
        [8.2, 19, 4, 340, 6500],
        [9.6, 17, 5, 380, 8000],
        [7.4, 21, 3, 300, 5500]
      ]
    },
    {
      id: 'travel', title: 'Holiday package', mark: '✈',
      blurb: 'Cost, length, places covered, stay quality and travel time.',
      criteria: [
        c('Total cost', '₹', 'min', 30),
        c('Number of days', 'days', 'max', 20),
        c('Places covered', 'places', 'max', 15),
        c('Hotel rating', 'stars /5', 'max', 20),
        c('Time spent travelling', 'hours', 'min', 15)
      ],
      options: ['Package A', 'Package B', 'Package C'],
      values: [
        [38000, 5, 4, 3, 14],
        [52000, 7, 6, 4, 18],
        [45000, 6, 3, 5, 10]
      ]
    },
    {
      id: 'hotel', title: 'Hotel', mark: '⌂',
      blurb: 'Price per night, guest rating, location and facilities.',
      criteria: [
        c('Price per night', '₹', 'min', 35),
        c('Guest rating', 'score /10', 'max', 25),
        c('Distance to where you need to be', 'km', 'min', 20),
        c('Facilities', 'score /10', 'max', 20)
      ],
      options: ['Hotel A', 'Hotel B', 'Hotel C'],
      values: [
        [3200, 8.1, 2.5, 6],
        [4800, 9.0, 1.0, 8],
        [2500, 7.2, 6.0, 5]
      ]
    },
    {
      id: 'job', title: 'Job offer', mark: '⚒',
      blurb: 'Pay, commute, growth, work-life balance and security.',
      criteria: [
        c('Yearly pay', '₹ lakh', 'max', 30),
        c('Daily commute', 'minutes', 'min', 15),
        c('Growth prospects', 'score /10', 'max', 25),
        c('Work-life balance', 'score /10', 'max', 20),
        c('Job security', 'score /10', 'max', 10)
      ],
      options: ['Offer A', 'Offer B', 'Offer C'],
      values: [
        [9.5, 40, 6, 8, 9],
        [12, 75, 8, 5, 6],
        [10.5, 25, 7, 6, 7]
      ]
    },
    {
      id: 'college', title: 'College or course', mark: '♕',
      blurb: 'Fees, placements, teaching quality, distance and accreditation.',
      criteria: [
        c('Fees per year', '₹', 'min', 20),
        c('Placement rate', '%', 'max', 25),
        c('Teaching quality', 'score /10', 'max', 25),
        c('Distance from home', 'km', 'min', 10),
        c('Accreditation grade', 'CGPA /4', 'max', 20)
      ],
      options: ['College A', 'College B', 'College C'],
      values: [
        [85000, 72, 7, 15, 3.2],
        [140000, 90, 8, 120, 3.6],
        [60000, 55, 6, 8, 2.9]
      ]
    },
    {
      id: 'property', title: 'House or flat to rent', mark: '☖',
      blurb: 'Rent, space, distance to work, safety and amenities.',
      criteria: [
        c('Monthly rent', '₹', 'min', 30),
        c('Floor area', 'sq ft', 'max', 20),
        c('Distance to work', 'km', 'min', 20),
        c('Neighbourhood safety', 'score /10', 'max', 20),
        c('Amenities', 'score /10', 'max', 10)
      ],
      options: ['Flat A', 'Flat B', 'Flat C'],
      values: [
        [14000, 850, 6, 7, 6],
        [18500, 1100, 3, 8, 8],
        [11000, 700, 12, 6, 5]
      ]
    },
    {
      id: 'supplier', title: 'Supplier or vendor', mark: '⚖',
      blurb: 'Unit price, quality, delivery time, reliability and credit terms.',
      criteria: [
        c('Unit price', '₹', 'min', 30),
        c('Quality', 'score /10', 'max', 25),
        c('Delivery time', 'days', 'min', 15),
        c('On-time delivery record', '%', 'max', 20),
        c('Credit period', 'days', 'max', 10)
      ],
      options: ['Supplier A', 'Supplier B', 'Supplier C'],
      values: [
        [420, 7, 5, 92, 30],
        [465, 9, 7, 97, 45],
        [395, 6, 3, 85, 15]
      ]
    },
    {
      id: 'custom', title: 'Custom decision', mark: '+',
      blurb: 'Start empty and set your own options and criteria.',
      criteria: [
        c('Criterion 1', '', 'max', 50),
        c('Criterion 2', '', 'max', 50)
      ],
      options: ['Option A', 'Option B'],
      values: null
    }
  ];
})(typeof self !== 'undefined' ? self : this);
